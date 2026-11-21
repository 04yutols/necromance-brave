import type { projectNecromanceStory } from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';

export type ObservedStory = ReturnType<typeof projectNecromanceStory>;
type StoryEntry = ObservedStory['entries'][number];
type StoryLine = StoryEntry['pages'][number];

function storyLine(line: StoryLine, current = false) {
  return `<div class="nc-story-line" data-story-role="${esc(line.role)}"${current ? ' data-current-story-line' : ''}>
    ${line.speaker ? `<strong>${esc(line.speaker)}</strong>` : ''}
    <p>${esc(line.text)}</p>
  </div>`;
}

export function storyConversation(entry: StoryEntry, pageIndex: number, scenery: string) {
  const displayed = entry.pages.filter(line => line.seen && line.pageIndex <= pageIndex);
  return `<section class="nc-story-conversation" aria-label="${esc(entry.title)}">
    ${scenery ? `<div class="nc-story-art" aria-hidden="true">${scenery}</div>` : ''}
    <div class="nc-story-lines">${displayed.map(line => storyLine(line, line.pageIndex === pageIndex)).join('')}</div>
  </section>`;
}

export function storyTranscript(entry: StoryEntry) {
  if (!entry.read) return '';
  return `<details class="nc-story-transcript" data-story-transcript>
    <summary>記録を読み返す</summary>
    <div class="nc-story-lines">${entry.pages.map(line => storyLine(line)).join('')}</div>
  </details>`;
}
