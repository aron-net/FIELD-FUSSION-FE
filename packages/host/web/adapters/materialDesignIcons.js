import materialDesignIconsFontUrl from '@react-native-vector-icons/material-design-icons/fonts/MaterialDesignIcons.ttf';

const FONT_STYLE_ID = 'field-fussion-material-design-icons';

export const registerMaterialDesignIconsFont = (
  documentRef = globalThis.document,
) => {
  if (!documentRef?.head) {
    throw new Error('The browser document is unavailable for icon fonts.');
  }
  if (documentRef.getElementById(FONT_STYLE_ID)) {
    return;
  }

  const style = documentRef.createElement('style');
  style.id = FONT_STYLE_ID;
  style.textContent = `
    @font-face {
      font-family: 'MaterialDesignIcons';
      src: url("${materialDesignIconsFontUrl}") format('truetype');
      font-style: normal;
      font-weight: normal;
      font-display: block;
    }
  `;
  documentRef.head.appendChild(style);
};
