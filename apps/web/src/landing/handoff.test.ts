import { expect, test } from "bun:test";
import { fileToRecord, handoff, recordToFile } from "./handoff";

const hasIndexedDb = typeof indexedDB !== "undefined";

test("handoff records round-trip file metadata and bytes", async () => {
  const original = new File(["payload"], "payload.pdf", {
    type: "application/pdf",
    lastModified: 123456,
  });
  const restored = recordToFile(await fileToRecord(original));

  expect(restored.name).toBe(original.name);
  expect(restored.type).toBe(original.type);
  expect(restored.lastModified).toBe(original.lastModified);
  expect(await restored.text()).toBe(await original.text());
});

test.skipIf(!hasIndexedDb)("handoff stores and consumes a file once (requires IndexedDB)", async () => {
  const ticket = crypto.randomUUID();
  const file = new File(["payload"], "payload.pdf", { type: "application/pdf" });

  await handoff(ticket, file);
  const consumed = await handoff(ticket);

  expect(consumed?.name).toBe("payload.pdf");
  expect(await consumed?.text()).toBe("payload");
  expect(await handoff(ticket)).toBeUndefined();
});

test.skipIf(!hasIndexedDb)("handoff keeps tickets independent (requires IndexedDB)", async () => {
  const firstTicket = crypto.randomUUID();
  const secondTicket = crypto.randomUUID();
  await handoff(firstTicket, new File(["first"], "first.pdf"));
  await handoff(secondTicket, new File(["second"], "second.pdf"));

  expect((await handoff(secondTicket))?.name).toBe("second.pdf");
  expect((await handoff(firstTicket))?.name).toBe("first.pdf");
});
