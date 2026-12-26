import { expect, test } from "vitest";
import { imageType, saveImage } from "../src/lib/storage.js";

test("accepts only real JPEG and PNG photos up to 5 MB, and says so when storage is not set up", async () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  expect(imageType(jpg)?.mime).toBe("image/jpeg");
  expect(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.ext).toBe("png");
  for (const fake of ["<svg onload=alert(1)>", "<html>", "GIF89a", ""]) {
    await expect(saveImage("jobs", new Uint8Array(Buffer.from(fake)))).rejects.toMatchObject({ code: "NOT_AN_IMAGE" });
  }
  await expect(saveImage("jobs", new Uint8Array(5 * 1024 * 1024 + 1))).rejects.toMatchObject({ code: "TOO_LARGE" });
  await expect(saveImage("jobs", jpg)).rejects.toMatchObject({ code: "STORAGE_UNAVAILABLE" });
});
