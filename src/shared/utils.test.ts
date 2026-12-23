import { describe, expect, it } from 'vitest';
import { naturalCompare } from './utils';

describe('naturalCompare', () => {
  it('sorts numbered filenames naturally', () => {
    expect(['page10.png', 'page2.png', 'page1.png'].sort(naturalCompare)).toEqual(['page1.png', 'page2.png', 'page10.png']);
  });
});
