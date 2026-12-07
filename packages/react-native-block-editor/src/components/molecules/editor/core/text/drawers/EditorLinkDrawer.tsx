/**
 * EditorLinkDrawer — 链接编辑抽屉。
 * 支持插入、编辑、移除超链接。
 *
 * 键盘避让：用 FormKeyboardAwareScrollView 包内容，聚焦 input 自动滚到可见区。
 * Done 按钮由 AppDrawer 内置的 DoneKeyboardAccessory 提供（numeric 字段自动触发）。
 * 不再手动监听 keyboardWillChangeFrame 做 translateY。
 *
 * 文案为内部英文常量，不做 i18n；RemoveLink 仅在编辑已有链接时出现。
 */
import React, { useCallback, useRef } from 'react';
import type { TextInputInstance } from 'react-native';

import { AppButton } from "../../../../../atoms/ui/AppButton";
import { AppDrawer } from "../../../../app-drawer/AppDrawer";
import { StackScreenContainer } from "../../../../app-drawer/stack/StackScreenContainer";
import type { EditorTextLinkDraft } from "../types";
import { FooterButtons } from "../../../../footer/FooterButtons";
import { FormKeyboardAwareScrollView } from "../../../../form/FormKeyboardAwareScrollView";
import { TextFieldForm } from "../../../../form/fields/base/TextFieldForm";
import {
  Form,
  type FormRef,
} from "../../../../form/functional/Form";
import { sizes } from "../../../../../../themes/appTheme";

import { useRteError } from '../../../RteErrorProvider';
import { sanitizeUrl } from '../../../utils/common';

const TEXT_TITLE = 'Edit Link';
const TEXT_INSERT_TITLE = 'Insert Link';
const TEXT_TEXT_LABEL = 'Text';
const TEXT_TEXT_PLACEHOLDER = 'Optional';
const TEXT_URL_LABEL = 'URL';
const TEXT_URL_PLACEHOLDER = 'https://';
const TEXT_SAVE = 'Save';
const TEXT_REMOVE = 'Remove Link';

// Form 要求 T 满足 Record<string, unknown>，EditorTextLinkDraft 是精确接口无 index signature
// 所以这里桥接一个满足约束的派生类型
interface LinkDrawerFormValues extends Record<string, unknown> {
  text: string;
  url: string;
}

export interface EditorLinkDrawerProps {
  draft: EditorTextLinkDraft;
  onClose: () => void;
  /**
   * Save 触发，参数为表单刚拿到的最新值。
   *
   * 为什么直接把 draft 透传过来：先前是 onChangeDraft(setState) 同步紧跟 onSubmit
   * → onSubmit 闭包读 linkDraft state（旧值），首次 Save 因为旧 url 为空被早退，
   * 要点 2 次才生效。直接传 draft 跳过闭包陷阱。
   */
  onSubmit: (nextDraft: EditorTextLinkDraft) => void;
  /** 仅在编辑已有链接时传入，触发显示 Remove Link。 */
  onRemove?: () => void;
  /** 是否是编辑已有链接模式，用于决定标题文案。 */
  isEditing?: boolean;
  /** Media hyperlinks use the URL without a text label. */
  hideTextField?: boolean;
  visible: boolean;
}

export function EditorLinkDrawer({
  draft,
  onClose,
  onSubmit,
  onRemove,
  isEditing = false,
  hideTextField = false,
  visible,
}: EditorLinkDrawerProps) {
  // AppDrawer destroyOnClose：每次打开重新挂载，Form 以最新 draft 为 initialValues。
  const formRef = useRef<FormRef<LinkDrawerFormValues>>(null);
  // RN 0.87：ref 类型换用生成版 TextInputInstance（携带 focus 等命令方法）。
  const urlInputRef = useRef<TextInputInstance>(null);
  const showError = useRteError();
  const canRemove = onRemove !== undefined;
  const title = isEditing ? TEXT_TITLE : TEXT_INSERT_TITLE;

  const handleTextSubmit = useCallback(() => {
    urlInputRef.current?.focus();
  }, []);

  const handleSubmit = () => {
    formRef.current?.submit().then(values => {
      if (!values) {
        return;
      }

      const url = values.url.trim();
      if (hideTextField && sanitizeUrl(url) === '#') {
        showError({ title: 'Enter a valid link URL' });
        return;
      }
      onSubmit({ text: hideTextField ? '' : values.text.trim() || url, url });
    });
  };

  return (
    <AppDrawer
      visible={visible}
      onClose={onClose}
      height="65%"
      title={title}
      containerProps={{
        style: { paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 },
      }}
      footer={<FooterButtons onPress={handleSubmit}>{TEXT_SAVE}</FooterButtons>}
    >
      <Form initialValues={draft as LinkDrawerFormValues} ref={formRef}>
        <StackScreenContainer
          container={FormKeyboardAwareScrollView}
          containerProps={{ style: { paddingVertical: sizes.md } }}
        >
          {!hideTextField && (
            <TextFieldForm
              clearable={false}
              label={TEXT_TEXT_LABEL}
              name="text"
              placeholder={TEXT_TEXT_PLACEHOLDER}
              returnKeyType="next"
              onSubmitEditing={handleTextSubmit}
            />
          )}
          <TextFieldForm
            autoCapitalize="none"
            autoCorrect={false}
            clearable={false}
            keyboardType="url"
            label={TEXT_URL_LABEL}
            name="url"
            placeholder={TEXT_URL_PLACEHOLDER}
            returnKeyType="done"
            textContentType="URL"
            ref={urlInputRef}
          />
          {canRemove ? (
            <AppButton fullWidth variant="outlined" onPress={onRemove}>
              {TEXT_REMOVE}
            </AppButton>
          ) : null}
        </StackScreenContainer>
      </Form>
    </AppDrawer>
  );
}
