export const launchImageLibrary = options =>
  new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = options?.mediaType === 'photo' ? 'image/*' : '*/*';
    input.multiple = (options?.selectionLimit || 1) !== 1;

    let settled = false;
    const finish = result => {
      if (settled) {
        return;
      }
      settled = true;
      window.removeEventListener('focus', handleWindowFocus);
      input.remove();
      resolve(result);
    };

    const handleWindowFocus = () => {
      window.setTimeout(() => {
        if (!input.files?.length) {
          finish({didCancel: true});
        }
      }, 300);
    };

    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        finish({didCancel: true});
        return;
      }

      const reader = new FileReader();
      reader.onerror = () =>
        finish({
          errorCode: 'others',
          errorMessage: 'The selected image could not be read.',
        });
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          finish({
            errorCode: 'others',
            errorMessage: 'The selected image could not be read.',
          });
          return;
        }

        const base64 = reader.result.split(',', 2)[1];
        if (!base64) {
          finish({
            errorCode: 'others',
            errorMessage: 'The selected image could not be read.',
          });
          return;
        }

        finish({
          assets: [
            {
              uri: reader.result,
              base64,
              type: file.type,
              fileName: file.name,
              fileSize: file.size,
            },
          ],
        });
      };
      reader.readAsDataURL(file);
    });

    window.addEventListener('focus', handleWindowFocus, {once: true});
    input.click();
  });
