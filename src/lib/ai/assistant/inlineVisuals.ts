import { LESSON_VISUAL_PROMPT, parseLessonVisual, type LessonVisual } from '../schemas/lessonVisual';

export const INLINE_VISUAL_INSTRUCTION = [
  'Include a relevant inline visual in the first answer when it makes a supported concept easier to understand. Do not wait for an explicit request to draw.',
  'Default to one useful diagram for a supported question about spatial directions, forces, a plotted relationship, how several parts fit together, or a molecule’s structure. For example, “Which way does the block accelerate on a smooth ramp rising to the left?” calls for a left-rising incline and appropriate force arrows, not text alone. A simple definition or single-number answer usually needs no figure.',
  'Give a concise direct answer and place the useful visual near the explanation it supports. Respect requests for text only or for no spoilers. Use at most two visuals, and omit a visual that would be guesswork, misleading, unsupported by the active sources, or not representable in the available formats.',
  'Put each visual data object in a fenced block beginning with three backticks and the exact language tag plethora-visual, and close it with three backticks on their own line.',
  'The tag belongs on the same line as the opening backticks. Start the JSON object on the next line. Do not use an indented code block.',
  'Include a short plain-language explanation as well. Do not use a visual if the data provided does not support it. Do not add or move source citations into the JSON.',
  LESSON_VISUAL_PROMPT.replace('Optional field "visual": ', 'Each block must contain ')
].join(' ');
export type InlineVisualPart = { type:'text'; content:string } | { type:'visual'; visual?:LessonVisual; partial?:boolean };
const visualTag = /^\s*plethora-visual[ \t]*:?\s*$/i;
const fence = /^ {0,3}(`{3,}|~{3,})([^\r\n]*)\r?\n?$/;
const MAX_VISUAL_SIZE = 8192;

function parsePayload(payload: string): LessonVisual | undefined {
  if (payload.length > MAX_VISUAL_SIZE) return;
  try { return parseLessonVisual(JSON.parse(payload)); } catch { return undefined; }
}

/** Find a complete object without treating braces inside JSON strings as structural. */
function balancedObjectLength(text: string): number {
  let depth=0, quoted=false, escaped=false;
  for (let i=0; i<Math.min(text.length,MAX_VISUAL_SIZE); i++) {
    const ch=text[i];
    if (quoted) {
      if (escaped) escaped=false;
      else if (ch==='\\') escaped=true;
      else if (ch==='"') quoted=false;
    } else if (ch==='"') quoted=true;
    else if (ch==='{') depth++;
    else if (ch==='}' && --depth===0) return i+1;
  }
  return -1;
}

/** Recover only a single explicit uphill direction, not a generic mention of left/right. */
function alignSingleIncline(parts: InlineVisualPart[]): InlineVisualPart[] {
  const inclines = parts.filter(part => part.type==='visual' && part.visual?.kind==='incline');
  if (inclines.length!==1) return parts;
  const directions = new Set<'left'|'right'>();
  for (const part of parts) {
    if (part.type!=='text') continue;
    let code: { char: string; length: number } | undefined;
    const prose = part.content.split(/(?<=\n)/).filter(line => {
      const marker = fence.exec(line);
      if (!code && marker) { code = { char: marker[1][0], length: marker[1].length }; return false; }
      if (!code) return true;
      if (marker && marker[1][0]===code.char && marker[1].length>=code.length && !marker[2].trim()) code = undefined;
      return false;
    }).join('').replace(/\*\*|__|[`*_]/g, '');
    for (const match of prose.matchAll(/\b(?:ramp|slope|incline)\s+(?:(?:that|which)\s+)?ris(?:es|ing)\s+(?:uphill\s+|upward\s+)?(?:to(?:wards?)?\s+)?(?:the\s+)?(left|right)\b/gi))
      directions.add(match[1].toLowerCase() as 'left'|'right');
  }
  return parts.map(part => {
    if (part.type!=='visual' || part.visual?.kind!=='incline') return part;
    const visual = part.visual;
    if (directions.size > 1 && !visual.rise) return { ...part, visual: undefined };
    if (directions.size!==1) return part;
    const [rise] = directions;
    if (visual.rise && visual.rise!==rise) return { ...part, visual: undefined };
    return visual.rise ? part : { ...part, visual: { ...visual, rise } };
  });
}

export function splitInlineVisuals(text:string):InlineVisualPart[] {
  if (!/plethora-visual/i.test(text)) return [{type:'text',content:text}];
  const parts:InlineVisualPart[]=[];
  const lines=text.split(/(?<=\n)/);
  const offsets=[0];
  for (const line of lines) offsets.push(offsets[offsets.length-1]+line.length);
  let start=0, seen=0, ordinary:{char:string;length:number}|undefined;
  function add(index:number,end:number,payload?:string,partial=false) {
    if (start<offsets[index]) parts.push({type:'text',content:text.slice(start,offsets[index])});
    if (seen++<2) parts.push({type:'visual',visual:payload===undefined?undefined:parsePayload(payload),partial});
    start=end;
  }
  for(let i=0;i<lines.length;i++) {
    const line=lines[i], marker=fence.exec(line);
    if (ordinary) {
      if (marker && marker[1][0]===ordinary.char && marker[1].length>=ordinary.length && !marker[2].trim()) ordinary=undefined;
      continue;
    }
    if (marker) {
      const info=marker[2].trim();
      let from=i+1;
      while(from<lines.length && !lines[from].trim()) from++;
      const taggedInside=(!info||info.toLowerCase()==='json') && visualTag.test(lines[from]??'');
      if (visualTag.test(info) || taggedInside) {
        const body=taggedInside?from+1:i+1;
        let close=body;
        while(close<lines.length) {
          const end=fence.exec(lines[close]);
          if(end && end[1][0]===marker[1][0] && end[1].length>=marker[1].length && !end[2].trim()) break;
          close++;
        }
        const count=offsets[close]-offsets[body];
        add(i,offsets[Math.min(lines.length,close+1)],close<lines.length && count<=MAX_VISUAL_SIZE?text.slice(offsets[body],offsets[close]):undefined,close===lines.length);
        i=close;
      } else ordinary={char:marker[1][0],length:marker[1].length};
      continue;
    }
    // Some models emit the literal marker, followed by a bare object.
    if (visualTag.test(line)) {
      let body=i+1;
      while(body<lines.length&&!lines[body].trim()) body++;
      if (!(lines[body]??'').trimStart().startsWith('{')) continue;
      const first=offsets[body]+lines[body].indexOf('{');
      const length=balancedObjectLength(text.slice(first,first+MAX_VISUAL_SIZE));
      if (length<0) { add(i,text.length,undefined,true); break; }
      const end=first+length;
      add(i,end,text.slice(first,end));
      i=body;
      while(i+1<lines.length&&offsets[i+1]<end) i++;
    }
  }
  if(start<text.length) parts.push({type:'text',content:text.slice(start)});
  return alignSingleIncline(parts);
}
