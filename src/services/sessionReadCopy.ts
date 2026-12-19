// Chat, single read, scope and optional live-call label in original saved slot order.
const labels = [
  [
    'Allow for this chat',
    'Read once',
    'When you ask, I can search these apps and read emails and files you select. Changes still need a tap.',
    'Allow for this call',
  ],
  [
    'इस चैट के लिए अनुमति दें',
    'एक बार पढ़ें',
    'आपके कहने पर इन ऐप्स में खोजूँगा और आपके चुने ईमेल व फ़ाइलें पढ़ूँगा। बदलाव के लिए टैप करना होगा।',
    'इस कॉल के लिए अनुमति दें',
  ],
  [
    'Is chat ke liye allow karo',
    'Sirf ek baar padho',
    'Aapke kehne par in apps mein search karunga aur aapke chune emails aur files padhunga. Changes ke liye tap karna hoga.',
    'Is call ke liye allow karo',
  ],
  [
    'এই চ্যাটের জন্য অনুমতি দিন',
    'একবার পড়ুন',
    'আপনি বললে এই অ্যাপগুলিতে খুঁজব এবং আপনার বাছা ইমেল ও ফাইল পড়ব। পরিবর্তনের জন্য ট্যাপ করতে হবে।',
    'এই কলের জন্য অনুমতি দিন',
  ],
  [
    'આ ચૅટ માટે મંજૂરી આપો',
    'એક વાર વાંચો',
    'તમે કહો ત્યારે આ ઍપમાં શોધીશ અને તમે પસંદ કરેલા ઈમેઇલ અને ફાઇલો વાંચીશ. ફેરફાર માટે ટૅપ કરવું પડશે.',
    'આ કૉલ માટે મંજૂરી આપો',
  ],
  [
    'ಈ ಚಾಟ್‌ಗೆ ಅನುಮತಿಸಿ',
    'ಒಮ್ಮೆ ಓದಿ',
    'ನೀವು ಕೇಳಿದಾಗ ಈ ಆ್ಯಪ್‌ಗಳಲ್ಲಿ ಹುಡುಕಿ ನೀವು ಆಯ್ಕೆ ಮಾಡಿದ ಇಮೇಲ್ ಮತ್ತು ಫೈಲ್‌ಗಳನ್ನು ಓದುತ್ತೇನೆ. ಬದಲಾವಣೆಗೆ ಟ್ಯಾಪ್ ಮಾಡಬೇಕು.',
    'ಈ ಕರೆಗೆ ಅನುಮತಿಸಿ',
  ],
  [
    'ഈ ചാറ്റിന് അനുവദിക്കുക',
    'ഒരിക്കൽ വായിക്കുക',
    'നിങ്ങൾ ചോദിക്കുമ്പോൾ ഈ ആപ്പുകളിൽ തിരഞ്ഞ് തിരഞ്ഞെടുത്ത ഇമെയിലുകളും ഫയലുകളും വായിക്കും. മാറ്റങ്ങൾക്ക് ടാപ്പ് ചെയ്യണം.',
    'ഈ കോളിന് അനുവദിക്കുക',
  ],
  [
    'या चॅटसाठी परवानगी द्या',
    'एकदाच वाचा',
    'तुम्ही सांगाल तेव्हा या अॅप्समध्ये शोधेन आणि तुम्ही निवडलेले ईमेल व फाइल्स वाचेन. बदलांसाठी टॅप करावे लागेल.',
    'या कॉलसाठी परवानगी द्या',
  ],
  [
    'ଏହି ଚାଟ୍ ପାଇଁ ଅନୁମତି ଦିଅନ୍ତୁ',
    'ଥରେ ପଢ଼ନ୍ତୁ',
    'ଆପଣ କହିଲେ ଏହି ଆପ୍‌ଗୁଡ଼ିକରେ ଖୋଜିବି ଓ ବାଛିଥିବା ଇମେଲ୍ ଓ ଫାଇଲ୍ ପଢ଼ିବି। ପରିବର୍ତ୍ତନ ପାଇଁ ଟ୍ୟାପ୍ କରନ୍ତୁ।',
    'ଏହି କଲ୍ ପାଇଁ ଅନୁମତି ଦିଅନ୍ତୁ',
  ],
  [
    'ਇਸ ਚੈਟ ਲਈ ਇਜਾਜ਼ਤ ਦਿਓ',
    'ਇੱਕ ਵਾਰ ਪੜ੍ਹੋ',
    'ਤੁਹਾਡੇ ਕਹਿਣ ’ਤੇ ਇਨ੍ਹਾਂ ਐਪਾਂ ਵਿੱਚ ਖੋਜਾਂਗਾ ਅਤੇ ਚੁਣੀਆਂ ਈਮੇਲਾਂ ਤੇ ਫਾਈਲਾਂ ਪੜ੍ਹਾਂਗਾ। ਬਦਲਾਅ ਲਈ ਟੈਪ ਕਰਨਾ ਪਵੇਗਾ।',
    'ਇਸ ਕਾਲ ਲਈ ਇਜਾਜ਼ਤ ਦਿਓ',
  ],
  [
    'இந்த அரட்டைக்கு அனுமதி',
    'ஒருமுறை படி',
    'நீங்கள் கேட்கும்போது இந்தச் செயலிகளில் தேடி, நீங்கள் தேர்ந்தெடுக்கும் மின்னஞ்சல்களையும் கோப்புகளையும் படிப்பேன். மாற்றங்களுக்குத் தட்ட வேண்டும்.',
    'இந்த அழைப்புக்கு அனுமதி',
  ],
  [
    'ఈ చాట్‌కు అనుమతించండి',
    'ఒక్కసారి చదవండి',
    'మీరు అడిగినప్పుడు ఈ యాప్‌లలో వెతికి మీరు ఎంచుకున్న ఇమెయిల్‌లు, ఫైల్‌లు చదువుతాను. మార్పులకు ట్యాప్ చేయాలి.',
    'ఈ కాల్‌కు అనుమతించండి',
  ],
  [
    'Permitir en este chat',
    'Leer una vez',
    'Cuando me lo pidas, buscaré en estas apps y leeré los correos y archivos que elijas. Los cambios requieren un toque.',
  ],
  [
    'Autoriser pour ce chat',
    'Lire une fois',
    'À ta demande, je peux chercher dans ces applis et lire les e-mails et fichiers choisis. Chaque modification demande une confirmation.',
  ],
  [
    'Permitir nesta conversa',
    'Ler uma vez',
    'Quando você pedir, posso pesquisar nestes apps e ler os e-mails e arquivos escolhidos. Toque para confirmar alterações.',
  ],
  [
    'Für diesen Chat erlauben',
    'Einmal lesen',
    'Auf Wunsch durchsuche ich diese Apps und lese ausgewählte E-Mails und Dateien. Änderungen bestätigst du per Tippen.',
  ],
  [
    'Consenti per questa chat',
    'Leggi una volta',
    'Su richiesta posso cercare in queste app e leggere le email e i file che scegli. Per le modifiche serve un tocco.',
  ],
  [
    'Toestaan voor deze chat',
    'Eenmalig lezen',
    'Op verzoek doorzoek ik deze apps en lees ik gekozen e-mails en bestanden. Tik om wijzigingen te bevestigen.',
  ],
  [
    'Zezwól w tym czacie',
    'Odczytaj raz',
    'Na prośbę przeszukam te aplikacje i przeczytam wybrane e-maile i pliki. Zmiany wymagają potwierdzenia dotknięciem.',
  ],
  [
    'Разрешить в этом чате',
    'Прочитать один раз',
    'По запросу я могу искать в этих приложениях и читать выбранные письма и файлы. Изменения нужно подтвердить нажатием.',
  ],
  [
    'Дозволити в цьому чаті',
    'Прочитати один раз',
    'На запит я шукатиму в цих застосунках і читатиму вибрані листи та файли. Зміни потрібно підтвердити дотиком.',
  ],
  [
    'Bu sohbet için izin ver',
    'Bir kez oku',
    'İstediğinde bu uygulamalarda arama yapıp seçtiğin e-postaları ve dosyaları okuyabilirim. Değişiklikler için dokunarak onay vermelisin.',
  ],
  [
    'السماح لهذه الدردشة',
    'القراءة مرة واحدة',
    'عند طلبك أبحث في هذه التطبيقات وأقرأ الرسائل والملفات التي تختارها. تحتاج التغييرات إلى تأكيد بنقرة.',
  ],
  [
    'אישור לשיחה הזו',
    'קריאה חד־פעמית',
    'לפי בקשתך אוכל לחפש ביישומים האלה ולקרוא הודעות דוא״ל וקבצים שבחרת. שינויים דורשים אישור בלחיצה.',
  ],
  [
    'اجازه برای این گفتگو',
    'یک بار بخوان',
    'به درخواست شما در این برنامه‌ها جستجو می‌کنم و ایمیل‌ها و فایل‌های انتخابی را می‌خوانم. تغییرات نیاز به تأیید با لمس دارند.',
  ],
  [
    'اس چیٹ کے لیے اجازت دیں',
    'ایک بار پڑھیں',
    'آپ کے کہنے پر ان ایپس میں تلاش کروں گا اور منتخب ای میلز اور فائلیں پڑھوں گا۔ تبدیلی کے لیے ٹیپ کرنا ہوگا۔',
  ],
  ['允许本次聊天', '仅读取一次', '我会按你的要求搜索这些应用，读取你选择的邮件和文件。更改时仍需点按确认。'],
  [
    'このチャットで許可',
    '今回だけ読む',
    '依頼に応じてこれらのアプリを検索し、選択したメールやファイルを読みます。変更にはタップでの確認が必要です。',
  ],
  [
    '이 채팅에서 허용',
    '한 번만 읽기',
    '요청하면 이 앱들을 검색하고 선택한 이메일과 파일을 읽을 수 있어요. 변경하려면 탭해서 확인해야 해요.',
  ],
  [
    'Izinkan untuk obrolan ini',
    'Baca sekali',
    'Jika diminta, saya dapat mencari di aplikasi ini dan membaca email serta file pilihanmu. Ketuk untuk menyetujui perubahan.',
  ],
  [
    'อนุญาตสำหรับแชตนี้',
    'อ่านครั้งเดียว',
    'เมื่อคุณขอ ฉันจะค้นหาในแอปเหล่านี้และอ่านอีเมลกับไฟล์ที่คุณเลือก การเปลี่ยนแปลงยังต้องแตะยืนยัน',
  ],
  [
    'Cho phép trong cuộc trò chuyện này',
    'Đọc một lần',
    'Khi bạn yêu cầu, tôi có thể tìm trong các ứng dụng này và đọc email, tệp bạn chọn. Bạn cần chạm để xác nhận thay đổi.',
  ],
  [
    'Payagan sa chat na ito',
    'Basahin nang isang beses',
    'Kapag hiniling mo, maghahanap ako sa mga app na ito at babasahin ang pinili mong email at file. I-tap para kumpirmahin ang mga pagbabago.',
  ],
  [
    'Ruhusu kwa gumzo hili',
    'Soma mara moja',
    'Ukiomba, nitatafuta kwenye programu hizi na kusoma barua pepe na faili utakazochagua. Gusa ili kuthibitisha mabadiliko.',
  ],
  [
    'Benarkan untuk sembang ini',
    'Baca sekali',
    'Apabila diminta, saya boleh mencari dalam aplikasi ini dan membaca e-mel serta fail pilihan anda. Ketik untuk mengesahkan perubahan.',
  ],
  [
    'Να επιτρέπεται στη συνομιλία',
    'Ανάγνωση μία φορά',
    'Όταν το ζητήσεις, θα αναζητώ σε αυτές τις εφαρμογές και θα διαβάζω επιλεγμένα email και αρχεία. Οι αλλαγές απαιτούν επιβεβαίωση με πάτημα.',
  ],
]
export function sessionReadCopy(lang: number, inCall = true) {
  const [chat, once, info, call] = labels[lang - 1] ?? labels[0]
  return { allow: inCall ? (call ?? labels[0][3]) : chat, once, info }
}
