package com.inline_text;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class PendingEditTest {
  @Test
  public void coalescesCompositionAndItsReplacementIntoOneCommittedEdit() {
    PendingEdit edit = new PendingEdit(2, 0, 1);
    edit.include(2, 1, 2);
    edit.include(2, 2, 1);

    assertEquals(2, edit.start);
    assertEquals(2, edit.previousEnd);
    assertEquals(3, edit.currentEnd);
  }

  @Test
  public void retainsUnchangedUtf16TextBetweenTwoEdits() {
    // Start with "a😀bc". Insert after the emoji, then replace the emoji.
    PendingEdit edit = new PendingEdit(3, 0, 1);
    edit.include(1, 2, 1);

    assertEquals(1, edit.start);
    assertEquals(3, edit.previousEnd);
    assertEquals(3, edit.currentEnd);
  }

  @Test
  public void coversDeletionToTheRightOfAnEarlierInsertion() {
    PendingEdit edit = new PendingEdit(2, 0, 2);
    edit.include(5, 1, 0);

    assertEquals(2, edit.start);
    assertEquals(4, edit.previousEnd);
    assertEquals(5, edit.currentEnd);
  }
}
