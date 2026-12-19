import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync as read } from "node:fs";
const apps = {
  "grocery-classic": "ph.edu.stockwise.app",
  "beverage-classic": "ph.edu.stockwise.beverage",
  "grocery-next": "ph.edu.stockwise.grocery.next",
  "beverage-next": "ph.edu.stockwise.beverage.next",
};
for (let [slug, id] of Object.entries(apps))
  test(slug + " package and resources", () => {
    let root = "apps/" + slug + "/",
      android = root + "android/",
      src = android + "src/main/";
    for (let f of [
      android + "build.gradle",
      src + "java/MainActivity.java",
      root + "source/entry.mjs",
    ])
      assert.ok(read(f, "utf8").includes(id));
    assert.ok(
      !read(src + "AndroidManifest.xml", "utf8").includes("uses-permission"),
    );
    assert.ok(read(root + "source/entry.mjs", "utf8").includes('app: "' + id + '"'));
    assert.ok(read(root + "assets/launcher.svg", "utf8").includes("<svg"));
    for (let [d, size] of Object.entries({
      mdpi: 48,
      hdpi: 72,
      xhdpi: 96,
      xxhdpi: 144,
      xxxhdpi: 192,
    })) {
      let b = read(src + "res/mipmap-" + d + "/launcher.png");
      assert.equal(b.readUInt32BE(16), size);
      assert.equal(b.readUInt32BE(20), size);
    }
  });
