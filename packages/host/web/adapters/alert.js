const formatMessage = (title, message) =>
  [title, message].filter(Boolean).join('\n\n');

export const Alert = {
  alert(title, message, buttons = [{text: 'OK'}]) {
    const text = formatMessage(title, message);
    if (buttons.length <= 1) {
      globalThis.window.alert(text);
      buttons[0]?.onPress?.();
      return;
    }

    const cancelButton =
      buttons.find(button => button.style === 'cancel') ??
      buttons[buttons.length - 1];
    const confirmButton =
      buttons.find(button => button !== cancelButton) ?? buttons[0];
    const accepted = globalThis.window.confirm(text);
    (accepted ? confirmButton : cancelButton)?.onPress?.();
  },
};
