import React, {createContext, useContext} from 'react';
import {
  Text as NativeText,
  TextInput as NativeTextInput,
  type TextInputProps,
  type TextProps,
} from 'react-native';

export type AppLanguage = 'en' | 'lg';

type AppLanguageContextValue = {
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => Promise<void>;
  t: (text: string) => string;
};

const luganda: Record<string, string> = {
  Account: 'Akawunti',
  'Account recovery': 'Zzaawo akawunti yo',
  Activities: 'Emirimu',
  Activity: 'Omulimu',
  'Activity title': 'Erinnya ly’omulimu',
  'Add a farm': 'Yongerako ffaamu',
  'Add a crop': 'Yongerako ekirime',
  'Add Crop': 'Yongerako ekirime',
  'Add Farm': 'Yongerako ffaamu',
  'Add farm': 'Yongerako ffaamu',
  'Add minimum quantity to basket': 'Yongera obungi obutono mu kisero',
  'Add to basket': 'Yongera mu kisero',
  'AI is not enabled on the server yet.': 'AI tefunisiddwa ku seva.',
  'Already have an account?': 'Olina dda akawunti?',
  'Area (acres)': 'Obunene (eka)',
  'Area unit': 'Ekigero ky’obunene',
  'Ask AI Agronomist': 'Buuza omukugu mu bulimi owa AI',
  'Ask about your farm…': 'Buuza ku ffaamu yo…',
  'Available listings': 'Ebiragiro ebiriwo',
  'Available quantity': 'Obungi obuliwo',
  'Back to Login': 'Ddayo ku Yingira',
  'Built for farmers': 'Yakolebwa okuyamba abalimi',
  Cancel: 'Sazaamu',
  'Certified maize seed': 'Ensigo ya kasooli ekakasiddwa',
  'Checkout reserves listed stock; payment and carrier booking are not connected.':
    'Okukakasa okugula kutereka ebintu ebiragiddwa; okusasula ne booking y’entambuza tebinnaba kuyungibwa.',
  'Confirm PIN': 'Kakasa PIN',
  'Confirm new PIN': 'Kakasa PIN empya',
  'Confirm today’s offer': 'Kakasa ekiragiro ky’olwaleero',
  'Create Account': 'Kola akawunti',
  'Create an account': 'Kola akawunti',
  'Create PIN': 'Teekawo PIN',
  'Create your farm account': 'Kola akawunti ya ffaamu yo',
  Crop: 'Ekirime',
  Crops: 'Ebirime',
  'Current location': 'Ekifo ky’oli kati',
  'Daily plan': 'Enteekateeka ya leero',
  Date: 'Ennaku z’omwezi',
  Delete: 'Sangula',
  'Delete farm': 'Sangula ffaamu',
  'Delivery address': 'Endagiriro y’okutwala ebintu',
  'Delivery method': 'Engeri y’okutambuza ebintu',
  "Didn't receive the code?": 'Tewafunye koodi?',
  'Dry maize grain': 'Kasooli omukalu',
  'Edit farm': 'Kyusa ffaamu',
  'Edit Profile': 'Kyusa ebikwata ku ggwe',
  Email: 'Email',
  'Email (optional)': 'Email (si kya buwaze)',
  English: 'Oluzungu',
  'Enter a valid Uganda mobile number.':
    'Wandiika ennamba ya ssimu entuufu eya Uganda.',
  'Enter the 9 digits after +256.': 'Wandiika ennamba 9 eziddirira +256.',
  'Enter your 4-digit PIN.': 'Wandiika PIN yo eya nnamba 4.',
  'Enter your PIN': 'Wandiika PIN yo',
  'EzyFarm account': 'Akawunti ya EzyFarm',
  'EzyFarm assistant': 'Omuyambi wa EzyFarm',
  'Example listing · not for sale':
    'Ekiragiro kya kyakulabirako · tekitundibwa',
  'Farm activity log': 'Ebyafaayo by’emirimu gya ffaamu',
  'Farm and animal support': 'Obuyambi ku ffaamu n’ebisolo',
  'Farm boundary': 'Ensalo ya ffaamu',
  'Farm records': 'Ebiwandiiko bya ffaamu',
  'Farm size': 'Obunene bwa ffaamu',
  Farms: 'Ffaamu',
  'Farming Opportunity': 'Omukisa mu bulimi',
  'Farming tips': 'Amagezi ag’obulimi',
  'First name': 'Erinnya lyo',
  'Forgot PIN?': 'Werabidde PIN?',
  'Free tier': 'Omutendera ogwa bwereere',
  'Go back': 'Ddayo',
  Harvest: 'Amakungula',
  Harvests: 'Amakungula',
  High: 'Ebbugumu erisinga obungi',
  Home: 'Awaka',
  'Hourly forecast': 'Obudde buli ssaawa',
  Humidity: 'Obunnyogovu',
  'Input & Seeds': 'Ebikozesebwa n’ensigo',
  Language: 'Olulimi',
  'Last name': 'Erinnya lya famire',
  'Loading farm records…': 'Ebiwandiiko bya ffaamu bitikkibwa…',
  'Loading listings…': 'Ebiragiro bitikkibwa…',
  'Loading saved records…': 'Ebiwandiiko ebiterekeddwa bitikkibwa…',
  Luganda: 'Oluganda',
  Market: 'Akatale',
  'Market prices': 'Emiwendo gy’akatale',
  Marketplace: 'Akatale',
  'Market reference prices': 'Emiwendo gy’akatale egy’okwebazirako',
  'Manage your farm, records and opportunities wherever you are.':
    'Fuga ffaamu yo, ebiwandiiko n’emikisa gy’obeera.',
  'Manual knapsack sprayer': 'Ekyuma ekifukirira eky’emisana',
  'Mobile number': 'Ennamba ya ssimu',
  'My Farms': 'Ffaamu zange',
  'My location': 'Ekifo kyange',
  'Next 12 hours': 'Essaawa 12 eziddako',
  'No listings found': 'Tewali biragiro bizuuliddwa',
  'No orders yet': 'Tewali biragiro',
  'No records yet': 'Tewali biwandiiko',
  'NPK 17-17-17 fertilizer': 'Ekinnyogoga NPK 17-17-17',
  'Orders & logistics': 'Ebiragiro n’entambula',
  'Orders & transport tracking': 'Ebiragiro n’okulondoola entambuza',
  Optional: 'Si kya buwaze',
  'PIN reset successfully': 'PIN ekyusiddwa bulungi',
  'PIN must contain exactly 4 digits.': 'PIN erina okubaamu ennamba 4 zokka.',
  'Place order': 'Teeka ekiragiro',
  'Plan around the weather':
    'Teekateeka emirimu okusinziira ku mbeera y’obudde',
  'Preparing guidance…': 'Amagezi gategekebwa…',
  Profile: 'Ebikwata ku ggwe',
  'Quantity (kg)': 'Obungi (kg)',
  Rain: 'Enkuba',
  'Rain chance': 'Omukisa gw’enkuba',
  'Rain mm': 'Enkuba mm',
  'Record a harvest': 'Wandiika amakungula',
  'Record farm activity': 'Wandiika omulimu gwa ffaamu',
  'Register a crop batch': 'Wandiika ekibinja ky’ebirime',
  'Reset PIN': 'Kyusa PIN',
  'Resetting PIN...': 'PIN ekyusibwa...',
  'Retry map': 'Ddamu otikke maapu',
  'Save activity': 'Tereka omulimu',
  'Save Profile': 'Tereka ebikwata ku ggwe',
  'Saved crop batches': 'Ebibinja by’ebirime ebiterekeddwa',
  'Saved harvests': 'Amakungula agaterekeddwa',
  'Search products, sellers or districts':
    'Noonya ebintu, abatunzi oba disitulikiti',
  'Search a place in Uganda or enter coordinates':
    'Noonya ekifo mu Uganda oba wandiika coordinates',
  'Section title': 'Omutwe gw’ekitundu',
  'See details': 'Laba ebisingawo',
  Select: 'Londa',
  'Sell harvest': 'Tunda amakungula',
  'Sell harvested produce': 'Tunda ebirime ebikunguddwa',
  'Send OTP': 'Weereza OTP',
  'Sending OTP...': 'Otuma OTP...',
  'Sign in': 'Yingira',
  'Sign in to EzyFarm': 'Yingira mu EzyFarm',
  'Signing in...': 'Oyingira...',
  'Sign Out': 'Fuluma',
  'Smart farming, simplified': 'Obulimi obw’amagezi, obwangu',
  'Tap for details': 'Kunyiga olabe ebisingawo',
  'Tap to filter offers': 'Kunyiga okusunsula ebiragiro',
  'Tools & Equipment': 'Ebikozesebwa n’ebyuma',
  'Today at a glance': 'Ebikwata ku leero mu bufunze',
  'Try again': 'Ddamu ogezeeko',
  'Update offer': 'Kakasa oba kyusa ekiragiro',
  'Use a 4 digit PIN.': 'Kozesa PIN eya nnamba 4.',
  'Verification code': 'Koodi y’okukakasa',
  'Verify OTP': 'Kakasa OTP',
  'Verifying...': 'Okakasa...',
  'Waiting to sync': 'Birindiridde okutambuza',
  Weather: 'Embeera y’obudde',
  'Your account is secure': 'Akawunti yo ekuumibwa bulungi',
  'Your basket': 'Ekisero kyo',
  'Your farm forecast': 'Obudde obusuubirwa ku ffaamu yo',
  'Your PIN must contain exactly 4 digits.':
    'PIN yo erina okubaamu ennamba 4 zokka.',
  '7-day outlook': 'Obudde obw’ennaku 7 eziddako',
  'Choose the language used in the app.':
    'Londa olulimi olugenda okukozesebwa mu pulogulaamu.',
  'Profile loaded': 'Ebikwata ku ggwe bitikkiddwa',
  'Your latest details are shown, but could not be saved for offline use.':
    'Ebikwata ku ggwe ebipya biragiddwa naye tebisobose kuterekebwa okukozesebwa nga toli ku yintaneeti.',
  'Showing saved profile': 'Biraga ebikwata ku ggwe ebiterekeddwa',
  'Your profile could not be refreshed from the server.':
    'Ebikwata ku ggwe tebisobodde kufuna bipya okuva ku seva.',
  'Profile unavailable': 'Ebikwata ku ggwe tebiriiwo',
  'Your account details could not be loaded.':
    'Ebikwata ku akawunti yo tebisobodde kutikkibwa.',
  'Invalid name': 'Erinnya si lituufu',
  'First and last names must have 2 characters.':
    'Erinnya n’erinnya lya famire birina okuba ne nnukuta 2 buli limu.',
  'Invalid email': 'Email si ntuufu',
  'Enter a valid email address or leave it empty.':
    'Wandiika email entuufu oba olekeewo nga njereere.',
  'Profile updated': 'Ebikwata ku ggwe biteereezeddwa',
  'Your details were updated on the server but could not be saved for offline use.':
    'Ebikwata ku ggwe biteereezeddwa ku seva naye tebisobose kuterekebwa okukozesebwa nga toli ku yintaneeti.',
  'Profile not saved': 'Ebikwata ku ggwe tebiterekeddwa',
  'Unable to sign out': 'Tetusobodde kufuluma',
  'Your session could not be removed from this device. Please try again.':
    'Tetusobodde kuggyawo akawunti yo ku kyuma kino. Ddamu ogezeeko.',
  'Loading account details': 'Ebikwata ku akawunti bittikkibwa',
  'Open farm quick actions': 'Bikkula ebikolwa eby’amangu ebya ffaamu',
  'Close quick actions': 'Ggalawo ebikolwa eby’amangu',
  'Quick actions': 'Ebikolwa eby’amangu',
  'What would you like to do?': 'Oyagala kukola ki?',
  'Create or update your farm profile':
    'Kola oba olongoose ebikwata ku ffaamu yo',
  'Log farm activity': 'Wandiika omulimu gwa ffaamu',
  'Save a farm task and sync it later':
    'Tereka omulimu gwa ffaamu ogutambuze oluvannyuma',
  'Record crops or harvest': 'Wandiika ebirime oba amakungula',
  'Save crop and harvest records to your farm account':
    'Tereka ebiwandiiko by’ebirime n’amakungula ku akawunti ya ffaamu yo',
  'Browse the market': 'Kebera akatale',
  'Explore produce, inputs and equipment':
    'Kebera ebirime, ebikozesebwa n’ebyuma',
  'Farm locations unavailable': 'Ebifo bya ffaamu tebiriiwo',
  'Opening your farm map': 'Eggulawo maapu ya ffaamu yo',
  'Location & boundary': 'Ekifo n’ensalo',
  'Photo support:': 'Obuyambi bw’ekifaananyi:',
  'FREE TIER': 'OMUTENDERA OGWA BWERERE',
  LIVE: 'EBIRAMU',
  CACHED: 'EBITEREKEDDWA',
  OFFLINE: 'TOOLI KU YINTANETI',
  'Farm name (required)': 'Erinnya lya ffaamu (kyetaagisa)',
  'No farms found': 'Tewali ffaamu zizuuniddwa',
  'No activities yet': 'Tewali mirimu giriwo',
  'No crops recorded yet': 'Tewali birime biwandiikiddwa',
  'No harvests recorded yet': 'Tewali makungula gawandiikiddwa',
  'Farm name': 'Erinnya lya ffaamu',
  'Crop type': 'Ekika ky’ekirime',
  'Growth stage': 'Emitendera gy’okukula',
  'Quantity harvested': 'Obungi obukunguddwa',
  'Farm activity': 'Omulimu gwa ffaamu',
  'Add record': 'Yongerako ekiwandiiko',
  'Save record': 'Tereka ekiwandiiko',
  'Save changes': 'Tereka enkyukakyuka',
  'Supplier details': 'Ebikwata ku mugaba',
  'Contact supplier': 'Tuukirira omugaba',
  'No suppliers available': 'Tewali bagaba baliwo',
  'No products found': 'Tewali bintu bizuuliddwa',
  'Demo listing': 'Ekiragiro eky’okulabirako',
  'Demo supplier': 'Omugaba eky’okulabirako',
  'Browse listings': 'Kebera ebiragiro',
  'Assistant is thinking...': 'Omuyambi alowooza...',
  'Type your question...': 'Wandiika ekibuuzo kyo...',
  'Take or choose a photo': 'Kwata oba londa ekifaananyi',
  'Crop health': 'Obulamu bw’ekirime',
  'Animal health': 'Obulamu bw’ensolo',
  'Send message': 'Weereza obubaka',
  'Create farm': 'Kola ffaamu',
  'Update farm': 'Longoosa ffaamu',
  'Save farm': 'Tereka ffaamu',
  'Farm details': 'Ebikwata ku ffaamu',
  'Farm address': 'Endagiriro ya ffaamu',
  'Search location': 'Noonya ekifo',
  'Enter farm details': 'Wandiika ebikwata ku ffaamu',
  'Network unavailable': 'Yintaneeti teriwo',
  'No activities recorded yet': 'Tewali mirimu giwandiikiddwa',
  'Weather guide': 'Ekitabo ky’embeera y’obudde',
  'AI advice': 'Amagezi ga AI',
  'Enter a valid Uganda mobile number, for example 700 123 456.':
    'Wandiika ennamba ya ssimu entuufu eya Uganda, okugeza 700 123 456.',
  'Enter your 4-digit PIN to continue.':
    'Wandiika PIN yo eya nnamba 4 ogende mu maaso.',
  'Something went wrong. Please try again.': 'Waliwo ekikyamu. Ddamu ogezeeko.',
  'Unable to connect to EzyFarm. Check your internet connection and try again.':
    'Tetusobodde kuyunga ku EzyFarm. Kebera yintaneeti yo oddemu ogezeeko.',
  'Phone number': 'Ennamba ya ssimu',
  '4 digits': 'Ennamba 4',
  'The code is valid for 5 minutes.': 'Koodi ekola okumala eddakiika 5.',
  'New PIN': 'PIN empya',
  '← Back': '← Ddayo',
  Uganda: 'Uganda',
  'Agri-Marketplace': 'Akatale k’ebyobulimi',
  'DEMO MARKET DATA': 'EBIWANDIIKO BY’AKATALE EBY’OKULABIRAKO',
  'Listings unavailable': 'Ebiragiro tebiriwo',
  'Prices unavailable': 'Emiwendo tegiriwo',
  'Loading market prices…': 'Emiwendo gy’akatale gittikkibwa…',
  'Recipient phone': 'Ennamba ya ssimu y’afuna',
  'Subtotal estimate': 'Omugatte ogubalirirwamu',
  'Publish listing': 'Fulumya ekiragiro',
  'Asking price per unit (UGX)': 'Omuwendo gwa buli kimu (UGX)',
  'No options available yet.': 'Tewali byakulonda biriiwo.',
  'Try AI advice again': 'Ddamu ofune amagezi ga AI',
  Personalized: 'Agakukwatako ggwe',
  Open: 'Bikkula',
  'Quick Actions': 'Ebikolwa eby’amangu',
  'Touch to start': 'Kunyiga okutandika',
  'View All': 'Laba byonna',
  'Enter Market →': 'Yingira mu katale →',
  'km/h wind': 'Empewo km/h',
  Low: 'Ekitono',
  'Farm planning window': 'Ekiseera eky’okuteekateeka ffaamu',
  Sun: 'Enjuba',
  Sunrise: 'Enjuba okuvaayo',
  Sunset: 'Enjuba okugwa',
  Wind: 'Empewo',
  'Wind gusts': 'Empewo ey’amaanyi',
  'Loading your farms': 'Ffaamu zo zittikkibwa',
  Retry: 'Ddamu ogezeeko',
  'Show farm': 'Laga ffaamu',
  '+ Add farm': '+ Yongerako ffaamu',
  'Loading map…': 'Maapu etikkibwa…',
  'Tap a field corner to add it to your boundary.':
    'Kunyiga ku nsonda y’ennimiro okugiyingiza mu nsalo yo.',
};

const normalize = (text: string) => text.trim().replace(/\s+/g, ' ');

export const translateText = (text: string, language: AppLanguage) => {
  if (language === 'en') {
    return text;
  }
  const trimmed = normalize(text);
  const translated = luganda[trimmed];
  if (!translated) {
    return text;
  }
  const start = text.indexOf(trimmed);
  return `${text.slice(0, start)}${translated}${text.slice(start + trimmed.length)}`;
};

export const AppLanguageContext = createContext<AppLanguageContextValue>({
  language: 'en',
  setLanguage: async () => {
    throw new Error('AppLanguageProvider is not mounted.');
  },
  t: text => text,
});

export const useAppLanguage = () => useContext(AppLanguageContext);

export type NativeTextInputRef = React.ElementRef<typeof NativeTextInput>;

export const LocalizedText = React.forwardRef<
  React.ElementRef<typeof NativeText>,
  TextProps
>(({children, accessibilityLabel, accessibilityHint, ...props}, ref) => {
  const {t} = useAppLanguage();
  const localizedChildren = React.Children.map(children, child =>
    typeof child === 'string' ? t(child) : child,
  );
  return (
    <NativeText
      {...props}
      ref={ref}
      accessibilityLabel={
        typeof accessibilityLabel === 'string'
          ? t(accessibilityLabel)
          : accessibilityLabel
      }
      accessibilityHint={
        typeof accessibilityHint === 'string'
          ? t(accessibilityHint)
          : accessibilityHint
      }>
      {localizedChildren}
    </NativeText>
  );
});
LocalizedText.displayName = 'LocalizedText';

export const LocalizedTextInput = React.forwardRef<
  NativeTextInputRef,
  TextInputProps
>(({placeholder, accessibilityLabel, accessibilityHint, ...props}, ref) => {
  const {t} = useAppLanguage();
  return (
    <NativeTextInput
      {...props}
      ref={ref}
      placeholder={placeholder ? t(placeholder) : placeholder}
      accessibilityLabel={
        typeof accessibilityLabel === 'string'
          ? t(accessibilityLabel)
          : accessibilityLabel
      }
      accessibilityHint={
        typeof accessibilityHint === 'string'
          ? t(accessibilityHint)
          : accessibilityHint
      }
    />
  );
});
LocalizedTextInput.displayName = 'LocalizedTextInput';
