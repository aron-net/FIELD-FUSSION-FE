import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import {View} from 'react-native';

const bridgeScript = `<script>
  window.ReactNativeWebView = {
    postMessage: function(data) {
      window.parent.postMessage({__ezyFarmWebView: true, data: String(data)}, '*');
    }
  };
  window.addEventListener('message', function(event) {
    if (event.source !== window.parent || !event.data || !event.data.__ezyFarmWebViewCommand) {
      return;
    }
    try {
      (0, eval)(event.data.script);
    } catch (error) {
      window.parent.postMessage({
        __ezyFarmWebView: true,
        error: String(error)
      }, '*');
    }
  });
</script>`;

const containerStyle = {flex: 1, overflow: 'hidden'};
const iframeStyle = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  border: 0,
};

const WebView = forwardRef(
  ({source, onMessage, onLoadEnd, onError, style, ...props}, ref) => {
    const iframeRef = useRef(null);
    const html = useMemo(() => {
      const sourceHtml = source?.html || '';
      if (!sourceHtml) {
        return sourceHtml;
      }

      return /<head[^>]*>/i.test(sourceHtml)
        ? sourceHtml.replace(/<head[^>]*>/i, head => `${head}${bridgeScript}`)
        : `${bridgeScript}${sourceHtml}`;
    }, [source?.html]);

    useImperativeHandle(
      ref,
      () => ({
        injectJavaScript(script) {
          iframeRef.current?.contentWindow?.postMessage(
            {__ezyFarmWebViewCommand: true, script},
            '*',
          );
        },
      }),
      [],
    );

    useEffect(() => {
      const handleMessage = event => {
        if (
          event.source !== iframeRef.current?.contentWindow ||
          !event.data?.__ezyFarmWebView
        ) {
          return;
        }

        if (event.data.error) {
          onError?.({
            nativeEvent: {description: event.data.error},
          });
          return;
        }

        onMessage?.({
          nativeEvent: {data: event.data.data},
        });
      };

      window.addEventListener('message', handleMessage);
      return () => window.removeEventListener('message', handleMessage);
    }, [onError, onMessage]);

    return (
      <View style={[containerStyle, style]}>
        <iframe
          ref={iframeRef}
          title={props.accessibilityLabel || 'Map'}
          src={source?.uri}
          srcDoc={html || undefined}
          sandbox="allow-scripts allow-forms"
          onLoad={onLoadEnd}
          onError={event =>
            onError?.({
              nativeEvent: {
                description: event.currentTarget.src || 'Map failed to load.',
              },
            })
          }
          style={iframeStyle}
        />
      </View>
    );
  },
);

WebView.displayName = 'WebView';

export {WebView};
