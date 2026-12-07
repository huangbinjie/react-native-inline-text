import { useState } from 'react';

import { AppTextInput } from "../../../../atoms/ui/AppTextInput";
import { AppDrawer } from "../../../app-drawer/AppDrawer";
import { FooterButtons } from "../../../footer/FooterButtons";
import { AppKeyboardAwareScrollView } from "../../../keyboard-accessories/AppKeyboardAwareScrollView";

export interface BookmarkEditSession {
  hash: string;
  update(hash: string): void;
}

export function BookmarkEditDrawer({
  visible,
  onClose,
  session,
}: {
  visible: boolean;
  onClose: () => void;
  session: BookmarkEditSession;
}) {
  const [hash, setHash] = useState(session.hash);
  return (
    <AppDrawer
      visible={visible}
      onClose={onClose}
      title="Edit bookmark"
      height="75%"
      container={AppKeyboardAwareScrollView}
      footer={
        <FooterButtons
          disabled={!hash.trim()}
          onPress={() => {
            session.update(hash.trim());
            onClose();
          }}
        >
          Update
        </FooterButtons>
      }
      footerBorder
    >
      <AppTextInput
        label="Bookmark link"
        value={hash}
        onChangeText={setHash}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
      />
    </AppDrawer>
  );
}
