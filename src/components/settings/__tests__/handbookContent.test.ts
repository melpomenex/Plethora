import { describe, expect, it } from "vitest";

import { renderMarkdown } from "../../../utils/markdown";

import { getHandbookMarkdown, stripEmbeddedTableOfContents } from "../handbookContent";

describe("handbookContent", () => {
  it("normalizes generated markdown before stripping the localized table of contents", () => {
    const markdown = "# 标题\n\n---## 目录\n\n1. [简介](#intro)\n\n## 简介\n\n正文\n";
    expect(stripEmbeddedTableOfContents(markdown)).toBe("# 标题\n\n---\n\n## 简介\n\n正文\n");
  });

  it("strips the embedded handbook table of contents", () => {
    const markdown = "# Title\n\n## Table of Contents\n\n1. [Intro](#intro)\n\n## Intro\n\nBody\n";
    expect(stripEmbeddedTableOfContents(markdown)).toBe("# Title\n\n## Intro\n\nBody\n");
  });

  it("returns localized handbook markdown when available", () => {
    expect(getHandbookMarkdown("zh")).toContain("# Plethora 用户手册");
    expect(getHandbookMarkdown("ja")).toContain("# Plethora ユーザーハンドブック");
    expect(getHandbookMarkdown("en")).toContain("# Plethora User Handbook");
    expect(getHandbookMarkdown("en")).toContain("On-Device Windows AI");
    expect(getHandbookMarkdown("de")).toContain("Windows-KI auf dem Gerät");
  });

  it.each([
    ["en", "Lessons and your starting point", "Practice a passage", "Diagrams in answers and original PDF figures", "Optional language profiles"],
    ["de", "Lektionen und Einstiegstest", "Eine Textstelle üben", "Diagramme in Antworten und PDF-Abbildungen", "Optionale Sprachprofile"],
    ["es", "Lecciones y punto de partida", "Practicar un pasaje", "Diagramas en respuestas y figuras de PDF", "Perfiles de idioma opcionales"],
    ["fr", "Leçons et point de départ", "S’entraîner sur un passage", "Schémas dans les réponses et figures d’un PDF", "Profils de langue facultatifs"],
    ["ja", "レッスンと理解度の事前確認", "選択した文章で練習する", "回答内の図と PDF の元の図", "任意の言語プロファイル"],
    ["zh", "开始课程与检查学习起点", "练习选中的段落", "回答中的示意图和 PDF 原图", "可选的语言档案"],
  ] as const)("includes the visual tutoring workflows in the %s Settings handbook", (locale, ...headings) => {
    const markdown = getHandbookMarkdown(locale);
    const document = new DOMParser().parseFromString(renderMarkdown(markdown), "text/html");
    const renderedHeadings = Array.from(document.querySelectorAll("h3"), (heading) => heading.textContent);
    for (const heading of headings) expect(renderedHeadings.includes(heading), heading).toBe(true);
  });

  it.each([
    ["en", "Personal prerequisites."], ["de", "Persönliche Voraussetzungen."],
    ["es", "Requisitos previos personales."], ["fr", "Prérequis personnels."],
    ["ja", "自分用の前提知識。"], ["zh", "个人先修关系。"],
  ] as const)("renders the personal prerequisite instructions in the %s handbook", (locale, label) => {
    const document = new DOMParser().parseFromString(renderMarkdown(getHandbookMarkdown(locale)), "text/html");
    expect(Array.from(document.querySelectorAll("strong")).some(el => el.textContent === label), label).toBe(true);
  });


  it.each([
    ["en","Start from a goal.","Reasoning across lessons.","Independent practice and side questions."],
    ["de","Mit einem Ziel beginnen.","Argumentation aus früheren Lektionen.","Eigenständiges Üben und Nebenfragen."],
    ["es","Empezar desde un objetivo.","Razonamiento de lecciones anteriores.","Práctica independiente y preguntas secundarias."],
    ["fr","Partir d’un objectif.","Raisonnement des leçons précédentes.","Pratique autonome et questions à part."],
    ["ja","目標から始める。","前のレッスンの推論。","自主練習と補足質問。"],
    ["zh","从学习目标开始。","复用以前课程的推理。","独立练习与补充问题。"],
  ] as const)("renders tutoring carry-forward workflows in the %s handbook", (locale,...labels) => {
    const document = new DOMParser().parseFromString(renderMarkdown(getHandbookMarkdown(locale)), "text/html");
    const rendered = new Set(Array.from(document.querySelectorAll('strong'), el=>el.textContent));
    for (const label of labels) expect(rendered.has(label),label).toBe(true);
  });


  it.each([
    ['en','Teach from a free-form goal.','Growing your reasoning graph.','Built-in dictation on Linux.'],
    ['de','Mit einem freien Lernziel beginnen.','Den Argumentationsgraphen erweitern.','Diktieren unter Linux.'],
    ['es','Aprender desde un objetivo libre.','Ampliar el gráfico de razonamiento.','Dictado en Linux.'],
    ['fr','Apprendre à partir d’un objectif libre.','Enrichir le graphe de raisonnement.','Dictée sous Linux.'],
    ['ja','自由な目標から学ぶ。','推論グラフを育てる。','Linux で音声入力する。'],
    ['zh','从自由目标开始学习。','扩展推理图谱。','在 Linux 上使用语音输入。'],
  ] as const)('renders the final tutoring workflows in the %s handbook',(locale,...labels)=>{
    const document=new DOMParser().parseFromString(renderMarkdown(getHandbookMarkdown(locale)),'text/html');
    const rendered=new Set(Array.from(document.querySelectorAll('strong'),el=>el.textContent));
    for(const label of labels)expect(rendered.has(label),label).toBe(true);
  });

  it.each(['en', 'de', 'es', 'fr', 'ja', 'zh'] as const)('shows the compound lookup workflow in the %s handbook', locale => {
    const markdown = getHandbookMarkdown(locale);
    expect(markdown.split('\n').some(line => line.includes('**Look up structure**') && line.includes('PubChem'))).toBe(true);
  });

  it.each([
    ["en", "Continue later", "Skip for now", "Upgrade document scheduling", "Change date"],
    ["de", "Später weiterlesen", "Vorerst überspringen", "Dokumentplanung aktualisieren", "Datum ändern"],
    ["es", "Continuar más tarde", "Omitir por ahora", "Actualizar la programación de documentos", "Cambiar fecha"],
    ["fr", "Continuer plus tard", "Passer pour l’instant", "Mettre à niveau la planification des documents", "Modifier la date"],
    ["ja", "あとで続ける", "いったんスキップ", "文書のスケジュールを更新", "日付を変更"],
    ["zh", "稍后继续", "暂时跳过", "升级文档调度", "更改日期"],
  ] as const)("renders the upgraded reading scheduler with real UI labels in %s", (locale, ...labels) => {
    const markdown = getHandbookMarkdown(locale);
    expect(markdown).not.toContain("Engaging FSRS-7");
    expect(markdown).not.toMatch(/ZXQ\d+QXZ|⟦\w+⟧/i);
    const doc = new DOMParser().parseFromString(renderMarkdown(markdown), "text/html");
    const rendered = new Set(Array.from(doc.querySelectorAll("strong"), (label) => label.textContent));
    for (const label of labels) expect(rendered.has(label), label).toBe(true);
  });

  it.each(["en", "de", "es", "fr", "ja", "zh"] as const)("renders the scheduling math and trace in %s", (locale) => {
    const doc = new DOMParser().parseFromString(renderMarkdown(getHandbookMarkdown(locale), { mathOutput: "mathml" }), "text/html");
    expect(Array.from(doc.querySelectorAll("strong")).some((el) => el.textContent === "A → B → D → C")).toBe(true);
    const formulas = Array.from(doc.querySelectorAll(".math-expression-block"));
    const eligibility = formulas.find((el) => el.textContent?.includes("E_i(t)"));
    expect(eligibility?.querySelector("math")).toBeTruthy();
    expect(formulas.find((el) => el.textContent?.includes("g_i^{"))?.querySelector("math mtable mtr + mtr")).toBeTruthy();
    expect(Array.from(doc.querySelectorAll("code")).some((el) => el.textContent === "(-p_i, T_i, i)")).toBe(true);
  });

  it.each([
    ["en", "Recent changes in the reader and on desktop", "Ask", "Show me"],
    ["de", "Neuerungen im Reader und auf dem Desktop", "Fragen", "Zeig es mir"],
    ["es", "Novedades del lector y de escritorio", "Preguntar", "Muéstrame"],
    ["fr", "Nouveautés de la liseuse et de l’application de bureau", "Poser une question", "Montre-moi"],
    ["ja", "リーダーとデスクトップ版の新機能", "質問する", "図を見る"],
    ["zh", "阅读器和桌面版的新功能", "提问", "给我看看"],
  ] as const)("renders the documented diagram, provider, and reader controls in %s",
    (locale, recent, ask, showMe) => {
      const source = getHandbookMarkdown(locale);
      expect(source).not.toContain("**Document Q&A**");
      const doc = new DOMParser().parseFromString(renderMarkdown(source), "text/html");
      expect(Array.from(doc.querySelectorAll("h3"), el => el.textContent)).toContain(recent);
      const labels = new Set(Array.from(doc.querySelectorAll("strong"), el => el.textContent));
      for (const label of [ask, showMe, "SVG", "PNG", "Visualize (3D / Diagram)",
        "Default AI model", "Use default", "Manage ChatGPT usage", "Kokoro-82M (Local)",
        ...Array.from({ length: 5 }, (_, i) => `Alt+${i + 1}`)]) {
        expect(labels.has(label), label).toBe(true);
      }
    });

  it("restores the introduction and key concepts in French", () => {
    const doc = new DOMParser().parseFromString(renderMarkdown(getHandbookMarkdown("fr")), "text/html");
    expect(Array.from(doc.querySelectorAll("h2"), el => el.textContent)).toContain("Introduction");
    expect(Array.from(doc.querySelectorAll("h3"), el => el.textContent)).toContain("Concepts clés");
  });

});
