package com.inline_text;

/** The same pending edit range in the committed and live UTF-16 buffers. */
final class PendingEdit {
  int start;
  int previousEnd;
  int currentEnd;

  PendingEdit(int start, int removedLength, int insertedLength) {
    this.start = start;
    previousEnd = start + removedLength;
    currentEnd = start + insertedLength;
  }

  void include(int offset, int removedLength, int insertedLength) {
    start = Math.min(start, offset);
    int affectedEnd = Math.max(currentEnd, offset + removedLength);
    previousEnd += affectedEnd - currentEnd;
    currentEnd = affectedEnd - removedLength + insertedLength;
  }
}
