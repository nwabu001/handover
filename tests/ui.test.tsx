// @vitest-environment jsdom
/**
 * End-to-end UI tests: the real React screens talk to the real Netlify Functions
 * handlers, which use a local Netlify Database and a fake AI Gateway.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { ctx, mockGateway, setGateway, startTestDatabase } from "./helpers.ts";
import structureFn from "../netlify/functions/structure.mts";
import createFn from "../netlify/functions/handovers.mts";
import handoverFn from "../netlify/functions/handover.mts";
import askFn from "../netlify/functions/ask.mts";
import questionsFn from "../netlify/functions/questions.mts";
import catchupFn from "../netlify/functions/catchup.mts";
import { ToastProvider } from "../src/components/Toast.tsx";
import { Landing } from "../src/pages/Landing.tsx";
import { Create } from "../src/pages/Create.tsx";
import { View } from "../src/pages/View.tsx";
import { Manage } from "../src/pages/Manage.tsx";
import { Privacy } from "../src/pages/Privacy.tsx";

type Handler = (req: Request, c: any) => Promise<Response>;
const ROUTES: Array<[RegExp, Handler, string[]]> = [
  [/^\/api\/structure$/, structureFn as Handler, []],
  [/^\/api\/handovers$/, createFn as Handler, []],
  [/^\/api\/handovers\/([^/]+)\/ask$/, askFn as Handler, ["slug"]],
  [/^\/api\/handovers\/([^/]+)\/catchup$/, catchupFn as Handler, ["slug"]],
  [/^\/api\/handovers\/([^/]+)\/questions(?:\/([^/]+))?$/, questionsFn as Handler, ["slug", "id"]],
  [/^\/api\/handovers\/([^/]+)$/, handoverFn as Handler, ["slug"]],
];

/** Routes the browser's fetch calls to the function handlers, like Netlify does. */
async function fakeNetlify(input: RequestInfo | URL, init: RequestInit = {}) {
  const url = new URL(String(input), "https://handover.test");
  for (const [re, handler, names] of ROUTES) {
    const m = re.exec(url.pathname);
    if (!m) continue;
    const params: Record<string, string> = {};
    names.forEach((n, i) => m[i + 1] && (params[n] = decodeURIComponent(m[i + 1]!)));
    const headers = new Headers(init.headers);
    headers.set("host", "handover.test");
    headers.set("origin", "https://handover.test");
    const req = new Request(url, { method: init.method ?? "GET", headers, body: init.body as BodyInit | undefined });
    return handler(req, ctx(params, "198.51.100.20"));
  }
  return new Response("not found", { status: 404 });
}

function app(path: string, element: ReactNode, routePath: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <Routes>
          <Route path={routePath} element={element} />
          <Route path="/h/:slug/manage" element={<Manage />} />
          <Route path="*" element={<div>other page</div>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

let stop: () => Promise<void>;
beforeAll(async () => {
  const t = await startTestDatabase();
  stop = t.stop;
  setGateway();
  vi.stubGlobal("fetch", fakeNetlify);
  // jsdom lacks these browser APIs.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  window.scrollTo = () => {};
  Element.prototype.scrollTo = function () {};
  Element.prototype.scrollIntoView = function () {};
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await stop?.();
});

describe("public pages", () => {
  test("landing page explains the app and links to the sample", () => {
    app("/", <Landing />, "/");
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /sample/i }).length).toBeGreaterThan(0);
  });

  test("privacy page discloses what is stored and sent to AI", () => {
    app("/privacy", <Privacy />, "/privacy");
    expect(screen.getByRole("heading", { name: "What we store" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "What goes to the AI" })).toBeTruthy();
    expect(screen.getByText(/Your raw notes are not stored/)).toBeTruthy();
  });

  test("the sample handover renders and answers a question", async () => {
    mockGateway([{ tool: { answer: "Daniel Reyes decides on the ramp by Jan 6.", coverage: "covered", referTo: "Daniel Reyes" } }]);
    app("/h/demo", <View />, "/h/:slug");
    await screen.findAllByText(/Maya/);
    expect(screen.getByText(/This is a sample handover/)).toBeTruthy();
    const box = screen.getAllByRole("textbox").find((el) => el.tagName === "TEXTAREA")!;
    fireEvent.change(box, { target: { value: "Who decides on the checkout ramp?" } });
    fireEvent.submit(box.closest("form")!);
    await screen.findByText("Daniel Reyes decides on the ramp by Jan 6.");
  });

  test("the owner's view of the sample is read-only", async () => {
    app("/h/demo/manage", <Manage />, "/h/:slug/manage");
    await screen.findByText(/owner's view of the sample/);
    const fieldset = screen.getByRole("group", { name: "Handover editor" }) as HTMLFieldSetElement;
    expect(fieldset.disabled).toBe(true);
    fireEvent.click(screen.getByRole("tab", { name: /Questions/ }));
    await screen.findByText(/While you were away/);
  });

  test("an unknown handover shows a friendly error", async () => {
    app("/h/nope123456", <View />, "/h/:slug");
    await screen.findByText("We couldn't find this handover");
  });
});

describe("creating, editing and sharing", () => {
  test("notes become a draft, which the owner edits, publishes and shares", async () => {
    const calls = mockGateway([
      {
        tool: {
          summary: "Launch prep is on track. Ken covers engineering.",
          workstreams: [{ name: "Spring launch", status: "at_risk", summary: "Landing page nearly done.", cover: "Ken Ito", nextSteps: ["Review copy"], links: [] }],
          openItems: [],
          decisions: [],
          contacts: [{ name: "Ken Ito", role: "Engineer", askAbout: "Anything technical", reach: "Slack @ken" }],
          risks: [],
          resources: [],
          faq: [],
        },
      },
    ]);
    const { container } = app("/new", <Create />, "/new");

    fireEvent.change(screen.getByLabelText(/Your name/), { target: { value: "Ada Obi" } });
    fireEvent.change(screen.getByLabelText(/Back on/), { target: { value: "2027-01-04" } });
    const notes = container.querySelector("#f-notes") as HTMLTextAreaElement;
    fireEvent.change(notes, {
      target: { value: "Spring launch is at risk, landing page nearly done. Ken Ito covers engineering, ask him on Slack. password: hunter2" },
    });
    fireEvent.submit(notes.closest("form")!);

    // Lands in the editor with the AI draft.
    await screen.findByText(/Your draft is ready/, {}, { timeout: 8000 });
    expect(calls).toHaveLength(1);
    expect(JSON.stringify(calls[0].body)).not.toContain("hunter2");
    expect(screen.getByDisplayValue("Spring launch")).toBeTruthy();
    expect(screen.getByText("Draft")).toBeTruthy();

    // The private key was remembered on this device.
    const saved = Object.values(JSON.parse(localStorage.getItem("handover:keys:v1") ?? "{}")) as Array<{ slug: string; key: string }>;
    expect(saved).toHaveLength(1);

    // Edit autosaves.
    fireEvent.change(screen.getByDisplayValue("Spring launch"), { target: { value: "Spring launch v2" } });
    await screen.findByText("All changes saved", {}, { timeout: 5000 });
    const slug = saved[0].slug as string;
    const check = await (await fakeNetlify(`/api/handovers/${slug}`, { headers: { "x-edit-key": saved[0].key } })).json();
    expect(check.handover.content.workstreams[0].name).toBe("Spring launch v2");

    // Publish, then the Share tab shows the links and the out-of-office message.
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await screen.findByRole("heading", { name: "Out-of-office message" });
    const share = screen.getByRole("tabpanel");
    expect(within(share).getByDisplayValue(new RegExp(`/h/${slug}$`))).toBeTruthy();
    expect(within(share).getByDisplayValue(new RegExp(`/h/${slug}/manage#k=`))).toBeTruthy();
    const pub = await (await fakeNetlify(`/api/handovers/${slug}`)).json();
    expect(pub.handover.status).toBe("published");
  });

  test("the editor asks for the private link when it's missing", async () => {
    app("/h/abcdefghij/manage", <Manage />, "/h/:slug/manage");
    await screen.findByText("This editor needs your private link");
  });
});
