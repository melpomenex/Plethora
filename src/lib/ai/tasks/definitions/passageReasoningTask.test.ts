import { describe, expect, it } from 'vitest';
import { parsePassageReasoning, passageReasoningTask, type PassageReasoningInput } from './passageReasoningTask';

const input: PassageReasoningInput = {
  excerpt: 'Gravity accelerates a sliding block down a frictionless slope.',
  question: { prompt: 'Where will the block go?', options: ['Up', 'Down', 'Sideways'], correct: 1, feedback: 'Gravity has a downslope component.' },
  originalTransfer: { prompt: 'What changes on an even slope?', options: ['Speed', 'Weight', 'Neither'], correct: 2, feedback: 'There is no acceleration along a flat surface.' },
  choice: 1, reasoning: 'Gravity always points along the ramp.',
};
const result = {
  reasoningQuote: 'always points along the ramp',
  feedback: 'The prediction is right, but gravity is vertical, not parallel to the ramp.',
  transfer: {
    prompt: 'If the ramp rises to the left instead, what changes about gravity itself?',
    options: ['It points down-right', 'It remains vertical', 'It points up-left'], correct: 1,
    feedback: 'Only the geometry has changed; gravity is still vertical.',
    hints: ['It stays vertical.'],
  },
};

describe('passage reasoning', () => {
  it('checks a literal learner quote, including when the same option has distinct reasoning', () => {
    expect(parsePassageReasoning(result, input)?.feedback).toMatch(/not parallel/);
    const alternate = { ...input, reasoning: 'I assume the normal force pushes it downhill.' };
    expect(parsePassageReasoning(result, alternate)).toBeNull();
    const fit = { ...result, reasoningQuote: 'normal force pushes', feedback: 'The normal force acts across the ramp, not along it.' };
    expect(parsePassageReasoning(fit, alternate)?.feedback).toMatch(/normal force acts/);
  });

  it('does not render hints; rejects repeated questions, repeated options and copied feedback', () => {
    expect(parsePassageReasoning(result, input)?.transfer).not.toHaveProperty('hints');
    expect(parsePassageReasoning({ ...result, transfer: { ...result.transfer, prompt: input.originalTransfer.prompt.toUpperCase() } }, input)).toBeNull();
    expect(parsePassageReasoning({ ...result, transfer: { ...result.transfer, options: ['Same', 'same.', 'Different'] } }, input)).toBeNull();
    expect(parsePassageReasoning({ ...result, feedback: input.question.feedback }, input)).toBeNull();
    expect(parsePassageReasoning({ ...result, transfer: { ...result.transfer, correct: -1 } }, input)).toBeNull();
    expect(parsePassageReasoning({ ...result, feedback: '<b>HTML</b>' }, input)).toBeNull();
  });

  it('labels both source and written answer as untrusted and bounds learner input', () => {
    const built = passageReasoningTask.buildInput({ ...input, reasoning: 'x'.repeat(700) }).text;
    expect(built).toContain(input.excerpt);
    expect(built).toContain('learner reasoning');
    expect(built).toContain('x'.repeat(600));
    expect(built).not.toContain('x'.repeat(601));
  });
});
