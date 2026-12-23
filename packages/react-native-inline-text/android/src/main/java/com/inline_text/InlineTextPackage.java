package com.inline_text;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;
import java.util.Arrays;
import java.util.List;

public final class InlineTextPackage implements ReactPackage {
  @Override
  public List<ViewManager> createViewManagers(ReactApplicationContext context) {
    return Arrays.asList(new InlineTextInputManager(), new InlineTextManager(), new DragSnapshotManager());
  }
}
