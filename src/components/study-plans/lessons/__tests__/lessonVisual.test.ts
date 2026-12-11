import { describe, expect, it } from 'vitest';
import { parseLessonVisual } from '../../../../lib/ai/schemas/lessonVisual';
import { validateTutorTurn } from '../../../../lib/ai/schemas/tutorTurn';

const hint = { move: 'hint', content: 'Look at the relationship.', hintLevel: 1, stuckDetected: false };

describe('lesson visual boundary', () => {
  it('accepts only the typed sequence and numeric plot', () => {
    expect(parseLessonVisual({kind:'sequence', labels:[' Start ', 'End']})).toEqual({kind:'sequence', labels:['Start', 'End']});
    expect(parseLessonVisual({kind:'quadratic', a:1,b:-2,c:0})).toEqual({kind:'quadratic',a:1,b:-2,c:0});
  });
  it.each([
    '<svg></svg>', {kind:'sequence',labels:['<svg>', 'end']}, {kind:'sequence',labels:[' ', 'end']},
    {kind:'sequence',labels:['start', 'https://example.test']}, {kind:'sequence',labels:Array(6).fill('x')},
    {kind:'sequence',labels:['start', 'x'.repeat(49)]}, {kind:'sequence',labels:['start','end'], css:'anything'},
    {kind:'quadratic',a:Infinity,b:0,c:0}, {kind:'quadratic',a:11,b:0,c:0}, {kind:'quadratic',a:'1',b:0,c:0},
  ])('drops malformed visual without dropping usable tutor text (%j)', visual => {
    expect(parseLessonVisual(visual)).toBeUndefined();
    const result = validateTutorTurn({...hint,visual});
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.content).toBe(hint.content);
      expect(result.value.visual).toBeUndefined();
    }
  });
});
