import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { gorselAdresi, Markdown } from "./Markdown";

vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));

const SHA = "c".repeat(40);
const KAYNAK = { repo: "anthropics/skills", sha: SHA, yol: "skills/pdf" };

beforeEach(() => {
  vi.mocked(openUrl).mockReset();
  vi.mocked(openUrl).mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
});

describe("Markdown", () => {
  it("markdown_https_baglantisi_tarayicida_acilir", () => {
    render(<Markdown metin="[Belgeler](https://example.com/a)" kaynak={KAYNAK} />);
    const a = screen.getByRole("link", { name: "Belgeler" });
    const olay = new MouseEvent("click", { bubbles: true, cancelable: true });
    fireEvent(a, olay);
    expect(olay.defaultPrevented).toBe(true);
    expect(openUrl).toHaveBeenCalledWith("https://example.com/a");
  });

  it("markdown_javascript_baglantisi_tiklanamaz", () => {
    const { container } = render(
      <Markdown
        metin={"[tıkla](javascript:alert(1)) [düz](http://example.com) [posta](mailto:a@b.c) [dosya](file:///C:/x) [göreli](docs/a.md)"}
        kaynak={KAYNAK}
      />,
    );
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(container.querySelector("a")).toBeNull();
    expect(screen.getByText("tıkla")).toBeTruthy();
    expect(screen.getByText("göreli")).toBeTruthy();
    fireEvent.click(screen.getByText("tıkla"));
    expect(openUrl).not.toHaveBeenCalled();
  });

  it("markdown_goreli_gorsel_raw_adrese_cevrilir", () => {
    const { container } = render(<Markdown metin={"![a](<./img/şekil 1.png>)\n\n![b](https://i.example.com/x.png)"} kaynak={KAYNAK} />);
    const srcler = Array.from(container.querySelectorAll("img")).map((i) => i.getAttribute("src"));
    expect(srcler).toEqual([
      `https://raw.githubusercontent.com/anthropics/skills/${SHA}/skills/pdf/img/%C5%9Fekil%201.png`,
      "https://i.example.com/x.png",
    ]);
  });

  it("markdown_tehlikeli_gorseller_gosterilmez", () => {
    const { container } = render(
      <Markdown metin={"![a](../gizli.png) ![b](http://x.com/a.png) ![c](javascript:alert(1)) ![d](/kok.png) ![e](a/%2E%2E/b.png)"} kaynak={KAYNAK} />,
    );
    expect(container.querySelector("img")).toBeNull();
  });

  it("markdown_ham_html_gosterilmez", () => {
    const { container } = render(
      <Markdown metin={'Merhaba <b>kalın</b>\n\n<img src="https://x.com/a.png" onerror="alert(1)">\n\n<script>alert(1)</script>'} kaynak={KAYNAK} />,
    );
    expect(container.querySelector("b, img, script")).toBeNull();
    expect(container.textContent).toContain("Merhaba");
    expect(container.textContent).not.toContain("alert");
  });

  it("markdown_gfm_tablosu_cizilir", () => {
    const { container } = render(<Markdown metin={"| Ad | Yaş |\n|---|---|\n| Ali | 3 |\n\n~~eski~~"} kaynak={KAYNAK} />);
    expect(container.querySelector("table")).not.toBeNull();
    expect(container.querySelectorAll("td")).toHaveLength(2);
    expect(container.querySelector("del")?.textContent).toBe("eski");
  });

  it("markdown_gorsel_tembel_ve_referanssiz", () => {
    const { container } = render(<Markdown metin={"![a](https://i.example.com/x.png)"} kaynak={KAYNAK} />);
    const img = container.querySelector("img")!;
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.getAttribute("referrerpolicy")).toBe("no-referrer");
  });

  it("markdown_gorev_listesi_ve_ham_html_kapali", () => {
    const { container } = render(<Markdown metin={"- [x] bitti\n- [ ] kaldı\n\n<b>kalin</b> <img src=x onerror=alert(1)>"} kaynak={KAYNAK} />);
    const kutular = container.querySelectorAll('input[type="checkbox"]');
    expect(kutular).toHaveLength(2);
    expect((kutular[0] as HTMLInputElement).checked).toBe(true);
    expect((kutular[0] as HTMLInputElement).disabled).toBe(true);
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("gorselAdresi_kurallari", () => {
    expect(gorselAdresi("img/a.png", KAYNAK)).toBe(`https://raw.githubusercontent.com/anthropics/skills/${SHA}/skills/pdf/img/a.png`);
    expect(gorselAdresi("img/a.png?raw=1#x", KAYNAK)).toBe(`https://raw.githubusercontent.com/anthropics/skills/${SHA}/skills/pdf/img/a.png`);
    expect(gorselAdresi("../a.png", KAYNAK)).toBeNull();
    expect(gorselAdresi("//evil.com/a.png", KAYNAK)).toBeNull();
    expect(gorselAdresi("data:image/png;base64,AAA", KAYNAK)).toBeNull();
    expect(gorselAdresi("a\\b.png", KAYNAK)).toBeNull();
    expect(gorselAdresi(undefined, KAYNAK)).toBeNull();
  });
});
