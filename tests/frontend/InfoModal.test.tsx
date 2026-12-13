// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InfoModal } from "../../src/components/InfoModal.tsx";

afterEach(cleanup);

describe("InfoModal accessibility", () => {
  it("renders nothing without a title", () => {
    const { container } = render(<InfoModal title={null} body={null} onClose={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("is an accessible labelled dialog", () => {
    render(<InfoModal title="Refund policy" body="Cancel any time." onClose={() => {}} />);
    expect(screen.getByRole("dialog", { name: "Refund policy" })).toHaveAttribute("aria-modal", "true");
  });

  it("closes with the Escape key and the close button", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<InfoModal title="T" body="B" onClose={onClose} />);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: /close information dialog/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
