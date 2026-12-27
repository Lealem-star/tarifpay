enum AppLanguage { en, am }

/// Bilingual English / Amharic strings matching Lekfel Driver App.html.
class AppStrings {
  const AppStrings._();

  static const Map<String, String> _am = {
    'Home': 'ዋና',
    'Dashboard': 'ዳሽቦርድ',
    'Wallet': 'ቦርሳ',
    'Route': 'መስመር',
    'Routes': 'መስመሮች',
    'Entries': 'ዕጣዎች',
    'My Entries': 'ዕጣዎቼ',
    'Refresh': 'አድስ',
    'Profile': 'መገለጫ',
    'Welcome': 'እንኳን ደህና መጡ',
    'Sign in to your driver account': 'ወደ አሽከርካሪ መለያዎ ይግቡ',
    'Phone Number': 'ስልክ ቁጥር',
    'PIN': 'ፒን',
    'Login': 'ግባ',
    'Forgot Password?': 'የይለፍ ቃልዎን ረሱት?',
    'Create a driver account': 'የአሽከርካሪ መለያ ይክፈቱ',
    'Finish Trip': 'ጉዞ ጨርስ',
    'Start Trip': 'ጉዞ ጀምር',
    'Total paid': 'ጠቅላላ የተከፈለ',
    'Riders': 'ተሳፋሪዎች',
    'Birr': 'ብር',
    'Balance': 'ቀሪ ሂሳብ',
    'Withdraw': 'ወጪ አድርግ',
    'Transactions': 'ግብይቶች',
    'Settings': 'ቅንብሮች',
    'Logout': 'ውጣ',
    'Cancel': 'ሰርዝ',
    'Save': 'አስቀምጥ',
    'Back': 'ተመለስ',
    'Create driver account': 'የአሽከርካሪ መለያ ክፈት',
    'Full Name': 'ሙሉ ስም',
    'Send verification code': 'የማረጋገጫ ኮድ ላክ',
    'Verify your phone': 'ስልክዎን ያረጋግጡ',
    'Verify & create account': 'አረጋግጥና መለያ ክፈት',
    'Add New Route': 'አዲስ መስመር ጨምር',
    'Your Routes': 'የእርስዎ መስመሮች',
    'Edit': 'አስተካክል',
    'Delete': 'ሰርዝ',
    'Statistics': 'ስታቲስቲክስ',
    'Total Income': 'ጠቅላላ ገቢ',
    'QR Code': 'QR ኮድ',
    'Edit Profile': 'መገለጫ አስተካክል',
    'Change PIN': 'ፒን ቀይር',
    'Notifications': 'ማሳወቂያዎች',
    'Offline payments': 'ከመስመር ውጭ ክፍያ',
    'Light': 'ብርሃን',
    'Dark': 'ጨለማ',
    'Continue': 'ቀጥል',
    'Not now': 'አሁን አይደለም',
    'App permissions': 'የመተግበሪያ ፈቃዶች',
    'TarifPay account': 'የታሪፍ ፔይ አካውንት',
    'Permissions intro':
        'ታሪፍ ፔይ ኢንተርኔት ባይኖርም ወይም ስክሪኑ ቢጠፋም ወንበሮችን እንደተከፈለ ለማሳየትና እያንዳንዱን ክፍያ ለማሰማት፣ እንዲሁም ትራፊክ የተጨናነቀበትንና የታክሲ እጥረት ያለበትን ቦታ በፍጥነት ለማሳወቅ እነዚህን ይፈልጋል።',
    'SMS messages': 'የኤስኤምኤስ መልእክቶች',
    'SMS desc 1':
        'ኢንተርኔት በሌለበት ጊዜ ወንበሮችን እንደተከፈለ ለማሳየትና ክፍያውን ለማሰማት ከታሪፍ ፔይ፣ ከአዲስፔይ እና ከባንኮች የሚመጡ የክፍያ መልእክቶችን ያነባል። ሌሎች መልእክቶች ችላ ይባላሉ።',
    'SMS desc 2': 'መልእክቶቹ በዚህ ስልክ ላይ ብቻ ይቆያሉ። በፍጹም አይላኩም፣ ለማንም አይጋሩም።',
    'Battery usage': 'የባትሪ አጠቃቀም',
    'Battery desc 1': 'ስክሪኑ ቢጠፋም ወይም መተግበሪያው ቢዘጋም ታሪፍ ፔይ ክፍያዎችን እንዲያሰማ ያስችላል።',
    'Battery desc 2': 'ያለበለዚያ አንድሮይድ ባትሪ ለመቆጠብ ታሪፍ ፔይን ሊያቆም ይችላል።',
  };

  static const Map<String, String> _en = {
    'Permissions intro':
        'TarifPay needs these to show seats as paid and announce each payment even without internet or with the screen off, and to quickly tell you where traffic is heavy and taxis are scarce.',
    'SMS desc 1':
        'Reads payment messages from TarifPay, AddisPay and banks so seats show as paid and the payment is announced when there is no internet. Other messages are ignored.',
    'SMS desc 2': 'Messages stay on this phone. They are never uploaded or shared.',
    'Battery desc 1':
        'Lets TarifPay announce payments when the screen is off or the app is closed.',
    'Battery desc 2': 'Otherwise Android may stop TarifPay to save battery.',
  };

  static String get(AppLanguage lang, String key) {
    if (lang == AppLanguage.am && _am.containsKey(key)) {
      return _am[key]!;
    }
    return _en[key] ?? key;
  }
}
