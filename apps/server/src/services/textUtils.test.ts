import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanLlmOutput,
  countWords,
  normalizeWhitespace,
  stripThinking,
} from './textUtils.js';

test('stripThinking: bỏ cặp marker đầy đủ', () => {
  const raw = '[Start thinking]suy luận tiếng Anh[End thinking]Nội dung tiếng Việt.';
  assert.equal(stripThinking(raw), 'Nội dung tiếng Việt.');
});

test('stripThinking: marker mở thiếu đóng thì bỏ tới hết', () => {
  const raw = 'Mở đầu.\n[Start thinking]phần bị cắt';
  assert.equal(stripThinking(raw), 'Mở đầu.');
});

test('stripThinking: marker đóng lẻ thì bỏ phần đầu', () => {
  const raw = 'rác trước đó[End thinking]Câu trả lời.';
  assert.equal(stripThinking(raw), 'Câu trả lời.');
});

test('stripThinking: hỗ trợ nhiều kiểu marker', () => {
  const raw = '<thinking>abc</thinking>Kết quả <|think|>xyz<|/think|>cuối.';
  assert.equal(stripThinking(raw), 'Kết quả cuối.');
});

test('normalizeWhitespace: CRLF, space cuối dòng, gộp dòng trống', () => {
  const raw = 'A  \r\n\r\n\r\nB\r\n';
  assert.equal(normalizeWhitespace(raw), 'A\n\nB');
});

test('cleanLlmOutput: kết hợp strip + normalize', () => {
  const raw = '[Thinking]abc[/Thinking]  Xin chào.  \n\n\n';
  assert.equal(cleanLlmOutput(raw), 'Xin chào.');
});

test('countWords: rỗng = 0, tiếng Việt tách theo khoảng trắng', () => {
  assert.equal(countWords('   '), 0);
  assert.equal(countWords('Một hai ba'), 3);
});
