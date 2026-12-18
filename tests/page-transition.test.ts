import assert from "node:assert/strict";
import test from "node:test";
import { PageTransitionController, PAGE_TRANSITION_TIMINGS, type TransitionClock } from "../lib/page-transition.ts";

type Timer = ReturnType<typeof setTimeout>;
class Clock implements TransitionClock {
  now = 0;
  private serial = 0;
  private tasks = new Map<Timer, { at: number; callback: () => void }>();
  setTimeout(callback: () => void, delay: number) {
    const id = ++this.serial as unknown as Timer;
    this.tasks.set(id, {at: this.now + delay, callback});
    return id;
  }
  clearTimeout(id: Timer) { this.tasks.delete(id); }
  advance(duration: number) {
    const end = this.now + duration;
    for (;;) {
      const next = [...this.tasks].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      this.now = next[1].at;
      this.tasks.delete(next[0]);
      next[1].callback();
    }
    this.now = end;
  }
  get pending() { return this.tasks.size; }
}

function fixture(path = "/") {
  const clock = new Clock(), controller = new PageTransitionController(clock);
  controller.arrive(path);
  controller.markReady(path, controller.getSnapshot().sequence);
  clock.advance(PAGE_TRANSITION_TIMINGS.enter);
  assert.equal(controller.getSnapshot().phase, "idle");
  return {clock, controller};
}

test("navigation covers for 120ms, waits for the destination, then reveals for 160ms", () => {
  const {clock, controller} = fixture();
  let navigations = 0;
  assert.equal(controller.begin("/setup", () => { navigations++; }), true);
  assert.equal(controller.isVisible("/"), false);
  clock.advance(119);
  assert.equal(navigations, 0);
  assert.equal(controller.getSnapshot().phase, "covering");
  clock.advance(1);
  assert.equal(navigations, 1);
  assert.equal(controller.getSnapshot().phase, "waiting");
  controller.arrive("/setup");
  controller.markReady("/setup", controller.getSnapshot().sequence);
  assert.equal(controller.getSnapshot().phase, "revealing");
  clock.advance(159);
  assert.equal(controller.isVisible("/setup"), false);
  clock.advance(1);
  assert.equal(controller.isVisible("/setup"), true);
  assert.equal(clock.pending, 0);
});

test("slow loading shows progress after 400ms and does not expose an unfinished page at 650ms", () => {
  const {clock, controller} = fixture();
  controller.begin("/game", () => {});
  clock.advance(120);
  controller.arrive("/game");
  clock.advance(399);
  assert.equal(controller.getSnapshot().progress, false);
  clock.advance(1);
  assert.equal(controller.getSnapshot().progress, true);
  clock.advance(250);
  assert.equal(controller.getSnapshot().phase, "waiting");
  controller.markReady("/game", controller.getSnapshot().sequence);
  assert.equal(controller.getSnapshot().progress, false);
  clock.advance(160);
  assert.equal(clock.pending, 0);
});

test("readiness from an old navigation or another page cannot release the active cover", () => {
  const {clock, controller} = fixture();
  const oldSequence = controller.getSnapshot().sequence;
  controller.begin("/setup", () => {});
  clock.advance(120);
  controller.arrive("/setup");
  const sequence = controller.getSnapshot().sequence;
  controller.markReady("/setup", oldSequence);
  controller.markReady("/", sequence);
  clock.advance(650);
  assert.equal(controller.getSnapshot().phase, "waiting");
  controller.markReady("/setup", sequence);
  clock.advance(160);
  assert.equal(controller.getSnapshot().phase, "idle");
});

test("rapid repeat clicks schedule one navigation and do not leak timers", () => {
  const {clock, controller} = fixture();
  let navigations = 0;
  const navigate = () => { navigations++; };
  assert.equal(controller.begin("/setup", navigate), true);
  for (let i = 0; i < 20; i++) assert.equal(controller.begin("/setup", navigate), false);
  clock.advance(120);
  assert.equal(controller.begin("/setup", navigate), false);
  controller.arrive("/setup");
  controller.markReady("/setup", controller.getSnapshot().sequence);
  assert.equal(controller.begin("/game", navigate), false);
  clock.advance(160);
  assert.equal(navigations, 1);
  assert.equal(clock.pending, 0);
});

test("a target name alone cannot reveal a route that has not actually arrived", () => {
  const {clock, controller} = fixture("/setup");
  controller.begin("/game", () => {});
  clock.advance(120);
  const sequence = controller.getSnapshot().sequence;
  controller.markAvailable("/game", sequence);
  controller.markReady("/game", sequence);
  assert.equal(controller.getSnapshot().phase, "waiting");
  controller.arrive("/game");
  controller.markReady("/game", sequence);
  clock.advance(160);
  assert.equal(controller.isVisible("/game"), true);
});

test("a mounted game is revealed to its existing fallback after its eight-second deadline", () => {
  const {clock, controller} = fixture("/setup");
  controller.begin("/game", () => {});
  clock.advance(120);
  controller.arrive("/game");
  const sequence = controller.getSnapshot().sequence;
  controller.markAvailable("/game", sequence);
  clock.advance(7_999);
  assert.equal(controller.getSnapshot().phase, "waiting");
  clock.advance(1);
  assert.equal(controller.getSnapshot().phase, "revealing");
  clock.advance(160);
  assert.equal(controller.isVisible("/game"), true);
  assert.equal(clock.pending, 0);
});

test("a route that never mounts fails safely, unlocks the source and can be retried", () => {
  const {clock, controller} = fixture();
  let navigations = 0, unlocked = 0;
  controller.begin("/setup", () => { navigations++; }, () => { unlocked++; });
  clock.advance(120 + 8_000);
  assert.equal(controller.getSnapshot().phase, "failed");
  assert.equal(unlocked, 1);
  assert.equal(controller.getSnapshot().progress, false);
  assert.equal(clock.pending, 0);
  assert.equal(controller.retry(), true);
  clock.advance(120);
  assert.equal(navigations, 2);
  controller.arrive("/setup");
  controller.markReady("/setup", controller.getSnapshot().sequence);
  clock.advance(160);
  assert.equal(controller.isVisible("/setup"), true);
});

test("synchronous and asynchronous navigation failures can return to the current page", async () => {
  for (const navigate of [() => { throw new Error("router unavailable"); }, () => Promise.reject(new Error("offline"))]) {
    const {clock, controller} = fixture();
    let unlocked = false;
    controller.begin("/setup", navigate, () => { unlocked = true; });
    clock.advance(120);
    await Promise.resolve();
    assert.equal(controller.getSnapshot().phase, "failed");
    assert.equal(unlocked, true);
    controller.cancel();
    clock.advance(160);
    assert.equal(controller.isVisible("/"), true);
    assert.equal(clock.pending, 0);
    assert.equal(controller.begin("/setup", () => {}), true);
    controller.dispose();
  }
});

test("history restores and authentication redirects follow the actual destination", () => {
  const {clock, controller} = fixture("/game");
  const oldSequence = controller.getSnapshot().sequence;
  controller.history("/setup");
  assert.equal(controller.getSnapshot().phase, "waiting");
  controller.markReady("/game", oldSequence);
  controller.arrive("/setup");
  controller.markReady("/setup", controller.getSnapshot().sequence);
  clock.advance(160);
  assert.equal(controller.isVisible("/setup"), true);
  controller.begin("/game", () => {});
  clock.advance(120);
  const requestedSequence = controller.getSnapshot().sequence;
  controller.arrive("/");
  controller.markReady("/game", requestedSequence);
  assert.equal(controller.getSnapshot().phase, "waiting");
  controller.markReady("/", controller.getSnapshot().sequence);
  clock.advance(160);
  assert.equal(controller.isVisible("/"), true);
  assert.equal(clock.pending, 0);
});

test("a rejected old navigation cannot interrupt a newer history destination", async () => {
  const {clock, controller} = fixture("/setup");
  let rejectNavigation: (error: Error) => void = () => { throw new Error("navigation not started"); };
  controller.begin("/game", () => {
    const pending = new Promise<void>((_resolve, reject) => { rejectNavigation = reject; });
    controller.history("/");
    controller.arrive("/");
    return pending;
  });
  clock.advance(120);
  controller.markReady("/", controller.getSnapshot().sequence);
  clock.advance(160);
  rejectNavigation(new Error("the abandoned request failed"));
  await Promise.resolve();
  assert.equal(controller.isVisible("/"), true);
  assert.equal(clock.pending, 0);
});

test("an authentication redirect can supersede a pending route without starting twice", () => {
  const {clock, controller} = fixture("/setup");
  let original = 0, redirects = 0, unlocked = 0;
  controller.begin("/game", () => { original++; }, () => { unlocked++; });
  clock.advance(120);
  assert.equal(controller.redirect("/", () => { redirects++; }), true);
  assert.equal(unlocked, 1);
  assert.equal(controller.redirect("/", () => { redirects++; }), false);
  clock.advance(120);
  controller.arrive("/");
  controller.markReady("/", controller.getSnapshot().sequence);
  clock.advance(160);
  assert.equal(original, 1);
  assert.equal(redirects, 1);
  assert.equal(controller.isVisible("/"), true);
  assert.equal(clock.pending, 0);
});

test("leaving through history unlocks the cached source before discarding its callback", () => {
  const {clock, controller} = fixture("/setup");
  let unlocked = 0;
  controller.begin("/game", () => {}, () => { unlocked++; });
  clock.advance(120);
  controller.history("/");
  assert.equal(unlocked, 1);
  controller.arrive("/");
  controller.markReady("/", controller.getSnapshot().sequence);
  clock.advance(160);
  assert.equal(controller.isVisible("/"), true);
});

test("a server redirect discards the abandoned navigation instead of retrying its old route", () => {
  const {clock, controller} = fixture("/setup");
  let navigations = 0, unlocked = 0;
  controller.begin("/game", () => { navigations++; }, () => { unlocked++; });
  clock.advance(120);
  controller.arrive("/");
  assert.equal(unlocked, 1);
  clock.advance(8_000);
  assert.equal(controller.getSnapshot().phase, "failed");
  assert.equal(controller.retry(), false);
  assert.equal(navigations, 1);
  controller.dispose();
});

test("cancelled navigation promises cannot fail the page after the source is restored", async () => {
  const {clock, controller} = fixture("/setup");
  let rejectNavigation: (error: Error) => void = () => { throw new Error("navigation not started"); };
  controller.begin("/game", () => new Promise<void>((_resolve, reject) => { rejectNavigation = reject; }));
  clock.advance(120 + 8_000);
  controller.cancel();
  clock.advance(160);
  assert.equal(controller.isVisible("/setup"), true);
  rejectNavigation(new Error("the cancelled request failed"));
  await Promise.resolve();
  assert.equal(controller.isVisible("/setup"), true);
  assert.equal(clock.pending, 0);
});

test("history accepts a cached page already committed before the popstate listener", () => {
  const {clock, controller} = fixture("/game");
  controller.arrive("/setup");
  controller.markReady("/setup", controller.getSnapshot().sequence);
  clock.advance(160);
  controller.history("/setup");
  controller.markReady("/setup", controller.getSnapshot().sequence);
  clock.advance(160);
  assert.equal(controller.isVisible("/setup"), true);
  assert.equal(clock.pending, 0);
});

test("reduced motion removes the exit delay and uses only a brief reveal", () => {
  const {clock, controller} = fixture();
  controller.setReducedMotion(true);
  let navigations = 0;
  controller.begin("/setup", () => { navigations++; });
  clock.advance(0);
  assert.equal(navigations, 1);
  controller.arrive("/setup");
  controller.markReady("/setup", controller.getSnapshot().sequence);
  clock.advance(79);
  assert.equal(controller.getSnapshot().phase, "revealing");
  clock.advance(1);
  assert.equal(controller.isVisible("/setup"), true);
});

test("disposing the controller cancels navigation, progress and deadline work", () => {
  const {clock, controller} = fixture();
  let navigations = 0, notifications = 0;
  controller.subscribe(() => { notifications++; });
  controller.begin("/setup", () => { navigations++; });
  const previous = notifications;
  controller.dispose();
  assert.equal(clock.pending, 0);
  clock.advance(100_000);
  assert.equal(navigations, 0);
  assert.equal(notifications, previous);
});

test("a readiness notification received during the exit is not lost", () => {
  const {clock, controller} = fixture("/setup");
  controller.begin("/setup", () => {});
  controller.markReady("/setup", controller.getSnapshot().sequence);
  clock.advance(120);
  assert.equal(controller.getSnapshot().phase, "revealing");
  clock.advance(160);
  assert.equal(controller.isVisible("/setup"), true);
  assert.equal(clock.pending, 0);
});
