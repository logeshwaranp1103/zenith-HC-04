import type { IssueType, SafetyAlert } from '@/engine/types';
import type { PatientLanguage } from '@/store/authStore';

export const PATIENT_COPY: Record<
  PatientLanguage,
  {
    langLabel: string;
    safetyBanner: string;
    myMedsTitle: string;
    myMedsSubtitle: string;
    currentListTitle: string;
    readOnlyBadge: string;
    matchedBadge: string;
    confirmedByDocBadge: string;
    excludedByDocBadge: string;
    verifyingBadge: string;
    prescribedAs: string;
    commonPurpose: string;
    notesTitle: string;
    notesSubtitle: string;
    noNotesTitle: string;
    noNotesBody: string;
    medicinesDiscussed: string;
    sharedBy: string;
    whatToDiscuss: string;
    downloadPdf: string;
  }
> = {
  en: {
    langLabel: 'English',
    safetyBanner: 'Do not stop or change any medicine without speaking to your doctor.',
    myMedsTitle: 'My Medicines',
    myMedsSubtitle: 'Read-only summary of medicines on file for',
    currentListTitle: 'Current Medicine List',
    readOnlyBadge: 'Read-only view',
    matchedBadge: 'Matched medicine',
    confirmedByDocBadge: 'Confirmed by doctor',
    excludedByDocBadge: 'Removed / excluded by doctor',
    verifyingBadge: 'Being verified by doctor',
    prescribedAs: 'Listed on prescription as',
    commonPurpose: 'Common purpose',
    notesTitle: 'Notes from my doctor',
    notesSubtitle: 'Plain-language medication notes your doctor chose to share with you',
    noNotesTitle: 'No shared notes from your doctor yet',
    noNotesBody:
      'Only notes your doctor explicitly chooses to share appear here. Please contact your clinic directly if you have questions about your prescription.',
    medicinesDiscussed: 'Medicines discussed',
    sharedBy: 'Shared by',
    whatToDiscuss: 'What to discuss with your doctor',
    downloadPdf: 'Download Summary PDF',
  },
  ta: {
    langLabel: 'தமிழ்',
    safetyBanner: 'உங்கள் மருத்துவரிடம் பேசாமல் எந்த மருந்தையும் நிறுத்தவோ மாற்றவோ வேண்டாம்.',
    myMedsTitle: 'என் மருந்துகள்',
    myMedsSubtitle: 'பட்டியலிடப்பட்ட மருந்துகளின் வாசிப்பு-மட்டும் சுருக்கம்:',
    currentListTitle: 'தற்போதைய மருந்து பட்டியல்',
    readOnlyBadge: 'வாசிப்பு மட்டும்',
    matchedBadge: 'சரிபார்க்கப்பட்ட மருந்து',
    confirmedByDocBadge: 'மருத்துவர் உறுதி செய்தார்',
    excludedByDocBadge: 'மருத்துவரால் நீக்கப்பட்டது',
    verifyingBadge: 'மருத்துவர் சரிபார்க்கிறார்',
    prescribedAs: 'மருந்து சீட்டில் உள்ள பெயர்',
    commonPurpose: 'பொதுவான பயன்பாடு',
    notesTitle: 'என் மருத்துவரின் குறிப்புகள்',
    notesSubtitle: 'உங்கள் மருத்துவர் உங்களுடன் பகிர்ந்த எளிய மொழி மருந்து குறிப்புகள்',
    noNotesTitle: 'மருத்துவர் பகிர்ந்த குறிப்புகள் இன்னும் இல்லை',
    noNotesBody:
      'உங்கள் மருத்துவர் பகிரும் குறிப்புகள் மட்டுமே இங்கு தெரியும். உங்கள் மருந்துகள் குறித்து சந்தேகம் இருந்தால் மருத்துவமனையைத் தொடர்பு கொள்ளவும்.',
    medicinesDiscussed: 'குறிப்பிடப்பட்ட மருந்துகள்',
    sharedBy: 'பகிர்ந்தவர்',
    whatToDiscuss: 'மருத்துவரிடம் பேச வேண்டியவை',
    downloadPdf: 'சுருக்க PDF பதிவிறக்கவும்',
  },
  hi: {
    langLabel: 'हिन्दी',
    safetyBanner: 'अपने डॉक्टर से बात किए बिना कोई भी दवा बंद न करें या न बदलें।',
    myMedsTitle: 'मेरी दवाइयाँ',
    myMedsSubtitle: 'आपकी दर्ज की गई दवाइयों का केवल-पढ़ने योग्य सारांश:',
    currentListTitle: 'वर्तमान दवा सूची',
    readOnlyBadge: 'केवल पढ़ने के लिए',
    matchedBadge: 'सत्यापित दवा',
    confirmedByDocBadge: 'डॉक्टर द्वारा पुष्ट',
    excludedByDocBadge: 'डॉक्टर द्वारा हटाया गया',
    verifyingBadge: 'डॉक्टर द्वारा जांच की जा रही है',
    prescribedAs: 'पर्चे पर लिखा नाम',
    commonPurpose: 'सामान्य उपयोग',
    notesTitle: 'मेरे डॉक्टर के नोट्स',
    notesSubtitle: 'आपके डॉक्टर द्वारा साझा की गई सरल भाषा की दवा जानकारी',
    noNotesTitle: 'अभी डॉक्टर द्वारा साझा कोई नोट नहीं है',
    noNotesBody:
      'केवल वही जानकारी यहाँ दिखती है जिसे आपके डॉक्टर ने साझा किया है। किसी भी प्रश्न के लिए कृपया अपने क्लिनिक से संपर्क करें।',
    medicinesDiscussed: 'चर्चा की गई दवाइयाँ',
    sharedBy: 'साझा किया गया',
    whatToDiscuss: 'डॉक्टर से क्या बात करें',
    downloadPdf: 'सारांश PDF डाउनलोड करें',
  },
};

export function localizedTopic(issueType: IssueType, lang: PatientLanguage): string {
  const map: Record<PatientLanguage, Record<IssueType, string>> = {
    en: {
      'Drug Interaction': 'How two of your medicines work together',
      'Duplicate Therapy': 'Medicines with overlapping effects',
      'Renal Dose Concern': 'Kidney dose check',
      Contraindication: 'Medicine & health condition check',
    },
    ta: {
      'Drug Interaction': 'இரண்டு மருந்துகள் சேர்ந்து செயல்படும் விதம்',
      'Duplicate Therapy': 'ஒரே மாதிரியான செயல்பாடு கொண்ட மருந்துகள்',
      'Renal Dose Concern': 'சிறுநீரக அளவு சரிபார்ப்பு',
      Contraindication: 'மருந்து மற்றும் உடல்நிலை சரிபார்ப்பு',
    },
    hi: {
      'Drug Interaction': 'दो दवाइयों का एक साथ असर',
      'Duplicate Therapy': 'एक जैसे असर वाली दवाइयाँ',
      'Renal Dose Concern': 'किडनी के अनुसार दवा की खुराक जांच',
      Contraindication: 'दवा और स्वास्थ्य स्थिति की जांच',
    },
  };
  return map[lang][issueType];
}

export function localizedPlainSummary(alert: SafetyAlert, lang: PatientLanguage): string {
  const meds = alert.medicinesInvolved.join(' & ');
  if (lang === 'ta') {
    switch (alert.issueType) {
      case 'Drug Interaction':
        return `${meds} ஆகியவற்றை ஒன்றாக எடுக்கும்போது பக்க விளைவுகள் ஏற்பட வாய்ப்புள்ளது. இதை உங்களுடன் ஆலோசிக்க உங்கள் மருத்துவர் பகிர்ந்துள்ளார்.`;
      case 'Duplicate Therapy':
        return `${meds} ஒரே மாதிரியான விளைவைக் கொண்டுள்ளன. தேவையான அளவை மட்டும் எடுக்க உங்கள் மருத்துவர் இதை உறுதிப்படுத்த விரும்புகிறார்.`;
      case 'Renal Dose Concern':
        return `உங்கள் தற்போதைய சிறுநீரக பரிசோதனைக்கு ஏற்ப ${meds} அளவை உங்கள் மருத்துவர் சரிபார்க்கிறார்.`;
      case 'Contraindication':
        return `உங்கள் உடல்நிலை விவரங்களுடன் ${meds} பொருந்துகிறதா என்பதை அடுத்த சந்திப்பில் பேச மருத்துவர் குறித்துள்ளார்.`;
    }
  }
  if (lang === 'hi') {
    switch (alert.issueType) {
      case 'Drug Interaction':
        return `${meds} को साथ लेने से दुष्प्रभाव हो सकते हैं। आपके डॉक्टर ने इसे आपके साथ चर्चा के लिए साझा किया है।`;
      case 'Duplicate Therapy':
        return `${meds} शरीर में एक जैसा काम करती हैं। आपके डॉक्टर आपकी सही खुराक की पुष्टि करना चाहते हैं।`;
      case 'Renal Dose Concern':
        return `आपकी हाल की किडनी जांच के अनुसार ${meds} की खुराक की समीक्षा आपके डॉक्टर कर रहे हैं।`;
      case 'Contraindication':
        return `आपकी स्वास्थ्य स्थिति के साथ ${meds} के उपयोग पर अगली भेंट में बात करने के लिए डॉक्टर ने यह नोट साझा किया है।`;
    }
  }
  switch (alert.issueType) {
    case 'Drug Interaction':
      return `Taking ${meds} together may cause side effects (${alert.explanation.split('.')[0].toLowerCase()}). Your doctor has shared this so you can review it together.`;
    case 'Duplicate Therapy':
      return `${meds} work in a similar way in your body. Your doctor wants to confirm your exact schedule so you do not take more than needed.`;
    case 'Renal Dose Concern':
      return `Your doctor is reviewing the dose of ${meds} to make sure it matches your current kidney function test.`;
    case 'Contraindication':
      return `Your doctor noted an important check between ${meds} and your health profile to discuss at your next visit or call.`;
  }
}
