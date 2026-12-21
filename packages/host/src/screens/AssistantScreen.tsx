import React, {useRef, useState} from 'react';

import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import {
  LocalizedText as Text,
  LocalizedTextInput as TextInput,
  useAppLanguage,
} from 'super-app-showcase-sdk';

import {useNavigation, useRoute} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {RouteProp} from '@react-navigation/native';
import {launchImageLibrary} from 'react-native-image-picker';
import {SafeAreaView} from 'react-native-safe-area-context';

import type {HomeStackParamList} from '../navigation/TabsNavigator';
import {
  askFarmAssistant,
  assessFarmImage,
  type AiChatTurn,
  type AiImageSubject,
} from '../services/aiApi';
import {colors} from '../theme';

type Message = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageUri?: string;
  failed?: boolean;
};

const AssistantMessageText = ({
  text,
  failed,
}: {
  text: string;
  failed: boolean;
}) => (
  <View>
    {text.split(/\r?\n/).map((line, index) => {
      if (!line.trim()) {
        return <View key={`space-${index}`} style={styles.markdownSpacer} />;
      }

      const heading = line.match(/^#{1,3}\s+(.+)$/);
      const bullet = line.match(/^\s*[-*]\s+(.+)$/);
      const numbered = line.match(/^\s*(\d+[.)])\s+(.+)$/);
      const content = heading?.[1] ?? bullet?.[1] ?? numbered?.[2] ?? line;
      const inlineParts = content
        .split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)
        .filter(Boolean);

      return (
        <Text
          key={`line-${index}`}
          style={[
            styles.messageText,
            heading && styles.markdownHeading,
            failed && styles.failedMessageText,
          ]}>
          {bullet ? <Text style={styles.markdownBullet}>• </Text> : null}
          {numbered ? (
            <Text style={styles.markdownBullet}>{numbered[1]} </Text>
          ) : null}
          {inlineParts.map((part, partIndex) => {
            const bold = part.startsWith('**') && part.endsWith('**');
            const italic = !bold && part.startsWith('*') && part.endsWith('*');
            const value = bold
              ? part.slice(2, -2)
              : italic
                ? part.slice(1, -1)
                : part;
            return (
              <Text
                key={`part-${partIndex}`}
                style={
                  bold ? styles.markdownBold : italic && styles.markdownItalic
                }>
                {value}
              </Text>
            );
          })}
        </Text>
      );
    })}
  </View>
);

const AssistantScreen = () => {
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const route = useRoute<RouteProp<HomeStackParamList, 'Assistant'>>();
  const context = route.params.context;
  const {language} = useAppLanguage();
  const scrollRef = useRef<ScrollView>(null);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hello! Ask me about your farm, or attach a clear crop or animal photo for cautious guidance. I cannot confirm a diagnosis from a photo.',
    },
  ]);
  const [text, setText] = useState('');
  const [subject, setSubject] = useState<AiImageSubject>('crop');
  const [attachment, setAttachment] = useState<{
    uri: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [sending, setSending] = useState(false);

  const formatAssistantError = (error: unknown) => {
    const message =
      error instanceof Error
        ? error.message
        : 'Please check your connection and try again.';
    if (/AI assistant is not configured/i.test(message)) {
      return 'AI is not enabled on the server yet. The backend administrator needs to add GEMINI_API_KEY to the deployed backend environment and restart the service.';
    }
    return `I couldn't get a response: ${message}`;
  };

  const addErrorMessage = (message: string) => {
    setMessages(current => [
      ...current,
      {
        id: `${Date.now()}-error`,
        role: 'assistant',
        text: message,
        failed: true,
      },
    ]);
  };

  const choosePhoto = async () => {
    if (sending) {
      return;
    }
    try {
      const result = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        includeBase64: true,
        maxWidth: 800,
        maxHeight: 800,
        quality: 0.5,
      });
      if (result.didCancel) {
        return;
      }
      if (result.errorCode) {
        throw new Error(
          result.errorMessage || 'The photo could not be opened.',
        );
      }
      const photo = result.assets?.[0];
      if (!photo?.uri || !photo.base64) {
        throw new Error('Choose a photo that can be read by this device.');
      }
      const mimeType = photo.type?.toLowerCase();
      if (
        mimeType !== 'image/jpeg' &&
        mimeType !== 'image/png' &&
        mimeType !== 'image/webp'
      ) {
        throw new Error('Please choose a JPEG, PNG, or WebP photo.');
      }
      if (photo.base64.length > 650000) {
        throw new Error(
          'That photo is too large to send. Choose a smaller or lower-resolution image.',
        );
      }
      setAttachment({
        uri: photo.uri,
        base64: photo.base64,
        mimeType,
      });
    } catch (error) {
      Alert.alert(
        'Photo unavailable',
        error instanceof Error ? error.message : 'Unable to open that photo.',
      );
    }
  };

  const send = async () => {
    if (sending) {
      return;
    }
    const messageText = text.trim();
    if (!messageText && !attachment) {
      return;
    }
    const userMessage = attachment
      ? messageText || `Please assess this ${subject} photo.`
      : messageText;
    if (attachment) {
      setMessages(current => [
        ...current,
        {
          id: `${Date.now()}-user`,
          role: 'user',
          text: userMessage,
          imageUri: attachment.uri,
        },
      ]);
    } else {
      setMessages(current => [
        ...current,
        {id: `${Date.now()}-user`, role: 'user', text: userMessage},
      ]);
    }
    setText('');
    const imageToSend = attachment;
    setAttachment(null);
    setSending(true);

    try {
      if (imageToSend) {
        const response = await assessFarmImage({
          imageBase64: imageToSend.base64,
          mimeType: imageToSend.mimeType,
          subject,
          note: userMessage,
          context,
          language,
        });
        setMessages(current => [
          ...current,
          {
            id: `${Date.now()}-assistant`,
            role: 'assistant',
            text: response.assessment,
          },
        ]);
      } else {
        const history: AiChatTurn[] = messages
          .filter(message => message.id !== 'welcome' && !message.failed)
          .slice(-8)
          .map(message => ({
            role: message.role === 'assistant' ? 'model' : 'user',
            text: message.text,
          }));
        const response = await askFarmAssistant({
          message: userMessage,
          history,
          context,
          language,
        });
        setMessages(current => [
          ...current,
          {
            id: `${Date.now()}-assistant`,
            role: 'assistant',
            text: response.reply,
          },
        ]);
      }
    } catch (error) {
      addErrorMessage(formatAssistantError(error));
    } finally {
      setSending(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({animated: true}), 100);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      <KeyboardAvoidingView
        style={[styles.screen, Platform.OS === 'web' && styles.webScreen]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => navigation.goBack()}
            style={styles.backButton}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>EzyFarm assistant</Text>
            <Text style={styles.subtitle}>Farm and animal support</Text>
          </View>
          <View style={styles.freeBadge}>
            <Text style={styles.freeBadgeText}>FREE TIER</Text>
          </View>
        </View>

        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            AI guidance can be wrong. Photos are not a confirmed diagnosis.
            Contact a veterinarian for severe animal symptoms.
          </Text>
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.messages}
          contentContainerStyle={styles.messagesContent}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() =>
            scrollRef.current?.scrollToEnd({animated: true})
          }>
          {messages.map(message => (
            <View
              key={message.id}
              style={[
                styles.message,
                message.role === 'user' ? styles.userMessage : styles.aiMessage,
                message.failed && styles.failedMessage,
              ]}>
              {message.imageUri ? (
                <Image source={{uri: message.imageUri}} style={styles.photo} />
              ) : null}
              {message.role === 'assistant' ? (
                <AssistantMessageText
                  text={message.text}
                  failed={Boolean(message.failed)}
                />
              ) : (
                <Text style={[styles.messageText, styles.userMessageText]}>
                  {message.text}
                </Text>
              )}
            </View>
          ))}
          {sending ? (
            <View style={styles.thinking}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.thinkingText}>Preparing guidance…</Text>
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.composer}>
          {attachment ? (
            <View style={styles.attachmentRow}>
              <Image source={{uri: attachment.uri}} style={styles.preview} />
              <Text style={styles.attachmentLabel}>
                {subject === 'crop' ? 'Crop photo' : 'Animal photo'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove photo"
                onPress={() => setAttachment(null)}>
                <Text style={styles.removeAttachment}>Remove</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.subjectRow}>
            <Text style={styles.subjectLabel}>Photo support:</Text>
            {(['crop', 'animal'] as const).map(option => (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityState={{selected: subject === option}}
                onPress={() => setSubject(option)}
                style={[
                  styles.subjectButton,
                  subject === option && styles.subjectButtonActive,
                ]}>
                <Text
                  style={[
                    styles.subjectButtonText,
                    subject === option && styles.subjectButtonTextActive,
                  ]}>
                  {option === 'crop' ? 'Crop' : 'Animal'}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.inputRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Attach a photo"
              disabled={sending}
              onPress={choosePhoto}
              style={styles.attachButton}>
              <Text style={styles.attachText}>＋</Text>
            </Pressable>
            <TextInput
              accessibilityLabel="Ask the farming assistant"
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder={
                attachment
                  ? 'Add symptoms or other details…'
                  : 'Ask about your farm…'
              }
              placeholderTextColor="#8A948D"
              multiline
              maxLength={1500}
              editable={!sending}
              returnKeyType="default"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              disabled={sending || (!text.trim() && !attachment)}
              onPress={send}
              style={[
                styles.sendButton,
                (sending || (!text.trim() && !attachment)) &&
                  styles.sendButtonDisabled,
              ]}>
              {sending ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.sendText}>↑</Text>
              )}
            </Pressable>
          </View>
          <Text style={styles.footerNote}>
            Photos are sent to the EzyFarm backend and Gemini for analysis; the
            backend does not save them.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {flex: 1, backgroundColor: colors.background},
  screen: {flex: 1},
  webScreen: {alignSelf: 'center', maxWidth: 1080, width: '100%'},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {fontSize: 36, lineHeight: 39, color: colors.primary},
  headerCopy: {flex: 1, marginLeft: 6},
  title: {fontSize: 17, fontWeight: '800', color: colors.onBackground},
  subtitle: {fontSize: 12, color: colors.secondary, marginTop: 2},
  freeBadge: {
    borderRadius: 10,
    backgroundColor: '#E8F3EC',
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  freeBadgeText: {fontSize: 10, fontWeight: '800', color: colors.primary},
  notice: {
    margin: 12,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFF5DD',
  },
  noticeText: {fontSize: 11, lineHeight: 16, color: '#674B1A'},
  messages: {flex: 1},
  messagesContent: {padding: 16, gap: 12},
  message: {
    maxWidth: '88%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  userMessage: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
    borderBottomRightRadius: 5,
  },
  aiMessage: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 5,
  },
  failedMessage: {backgroundColor: '#FFF1EF', borderColor: '#F1C5BE'},
  messageText: {fontSize: 14, lineHeight: 20, color: colors.onBackground},
  userMessageText: {color: '#FFFFFF'},
  failedMessageText: {color: '#8B2F25'},
  markdownSpacer: {height: 8},
  markdownHeading: {
    marginTop: 4,
    fontWeight: '800',
    color: colors.primary,
  },
  markdownBold: {fontWeight: '700'},
  markdownItalic: {fontStyle: 'italic'},
  markdownBullet: {fontWeight: '700', color: colors.primary},
  photo: {width: 210, height: 170, borderRadius: 10, marginBottom: 8},
  thinking: {flexDirection: 'row', alignItems: 'center', gap: 8},
  thinkingText: {fontSize: 12, color: colors.secondary},
  composer: {
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  subjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  subjectLabel: {fontSize: 11, color: colors.secondary},
  subjectButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#F0F3EF',
  },
  subjectButtonActive: {backgroundColor: colors.primary},
  subjectButtonText: {fontSize: 11, color: colors.secondary, fontWeight: '600'},
  subjectButtonTextActive: {color: '#FFFFFF'},
  inputRow: {flexDirection: 'row', alignItems: 'flex-end', gap: 8},
  attachButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8F3EC',
  },
  attachText: {fontSize: 26, lineHeight: 30, color: colors.primary},
  input: {
    flex: 1,
    maxHeight: 108,
    minHeight: 42,
    borderRadius: 18,
    backgroundColor: '#F3F5F2',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 9,
    color: colors.onBackground,
    fontSize: 14,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  sendButtonDisabled: {opacity: 0.45},
  sendText: {fontSize: 23, lineHeight: 27, color: '#FFFFFF', fontWeight: '700'},
  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  preview: {width: 38, height: 38, borderRadius: 8},
  attachmentLabel: {flex: 1, color: colors.onBackground, fontSize: 12},
  removeAttachment: {color: '#9A4035', fontSize: 12, fontWeight: '600'},
  footerNote: {
    fontSize: 10,
    color: colors.secondary,
    textAlign: 'center',
    marginTop: 7,
  },
});

export default AssistantScreen;
