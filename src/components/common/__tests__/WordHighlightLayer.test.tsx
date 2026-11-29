import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { buildDOMSectionInput, buildEpubSpeechSection, extractSpeechSectionsFromDOM } from "../../../utils/ttsTextExtraction";
import { WordHighlightLayer } from "../WordHighlightLayer";
import { ReaderSpeechIndex } from "../../../utils/readerSpeechIndex";

describe("WordHighlightLayer", () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
  });

  it("highlights the owning section from sectionContainers when the main container points elsewhere", () => {
    const sec0Body = document.createElement("div");
    sec0Body.textContent = "This was the environment he had built for himself.";
    const sec1Body = document.createElement("div");
    sec1Body.textContent = "This was the environment he had built for himself.";
    document.body.append(sec0Body, sec1Body);

    const index = new ReaderSpeechIndex([
      { key: "epub:0:ch1.xhtml", text: sec0Body.textContent },
      { key: "epub:1:ch2.xhtml", text: sec1Body.textContent },
    ]);
    const chunk = index.chunks[0];
    expect(chunk.sectionKey).toBe("epub:0:ch1.xhtml");

    const sectionContainers = new Map<string, HTMLElement>([
      ["epub:0:ch1.xhtml", sec0Body],
      ["epub:1:ch2.xhtml", sec1Body],
    ]);

    render(
      <WordHighlightLayer
        enabled={true}
        chunk={chunk}
        chunkText={chunk.text}
        wordOffset={2}
        container={sec1Body}
        sectionContainers={sectionContainers}
      />,
    );

    const sec0Marks = sec0Body.querySelectorAll(".tts-word-highlight");
    const sec1Marks = sec1Body.querySelectorAll(".tts-word-highlight");
    expect(sec0Marks.length).toBe(1);
    expect(sec0Marks[0].textContent).toBe("the");
    expect(sec1Marks.length).toBe(0);
  });
  it("moves between identical chapters within one utterance and clears a removed chapter", () => {
    const sections = [0, 1].map((index) => {
      const frame = document.createElement("iframe");
      document.body.append(frame);
      const body = frame.contentDocument!.body;
      body.innerHTML = "<p>The same words.</p>";
      return buildEpubSpeechSection(body, index, `ch${index}.xhtml`);
    });
    const [chunk] = new ReaderSpeechIndex(sections.map((section) => section.input)).chunks;
    expect(chunk.text).toBe("The same words. The same words.");
    const containers = new Map(sections.map(({ input, body }) => [input.key, body]));
    const props = { chunk, chunkText: chunk.text, sectionContainers: containers, enabled: true };
    const { rerender } = render(<WordHighlightLayer {...props} wordOffset={1} />);
    expect(sections[0].body.querySelector(".tts-word-highlight")?.textContent).toBe("same");

    rerender(<WordHighlightLayer {...props} wordOffset={4} />);
    expect(sections[0].body.querySelector(".tts-word-highlight")).toBeNull();
    expect(sections[1].body.querySelector(".tts-word-highlight")?.textContent).toBe("same");

    rerender(<WordHighlightLayer {...props} wordOffset={4} sectionContainers={new Map()} />);
    expect(sections[1].body.querySelector(".tts-word-highlight")).toBeNull();
  });

  it("marks the visible occurrence across inline formatting and skips reader chrome", () => {
    const root = document.createElement("article");
    root.innerHTML = '<nav>repeat</nav><p>repeat</p><p>re<strong>pe</strong>at<br>again</p>';
    document.body.append(root);
    const [section] = extractSpeechSectionsFromDOM(root);
    const [chunk] = new ReaderSpeechIndex([buildDOMSectionInput(section, "html")]).chunks;
    expect(chunk.text).toBe("repeat repeat again");
    const props = { enabled: true, chunk, chunkText: chunk.text, container: root };
    const { rerender, unmount } = render(<WordHighlightLayer {...props} wordOffset={1} />);
    const marks = [...root.querySelectorAll(".tts-word-highlight")];
    expect(marks.map((el) => el.textContent)).toEqual(["re", "pe", "at"]);
    expect(marks.every((el) => el.closest("p") === root.lastElementChild)).toBe(true);
    rerender(<WordHighlightLayer {...props} wordOffset={2} />);
    expect(root.querySelector(".tts-word-highlight")?.textContent).toBe("again");
    unmount();
    expect(root.innerHTML).toBe('<nav>repeat</nav><p>repeat</p><p>re<strong>pe</strong>at<br>again</p>');
  });

});
