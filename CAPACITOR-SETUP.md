# 📱 מדריך: מ-PWA לאפליקציה ב-App Store וב-Google Play

## מה כבר הוכן בריפו

- **`package.json`** + **`capacitor.config.json`** - הגדרות Capacitor (עוטף את קובץ ה-`index.html` הקיים באפליקציה ילידית אמיתית, בלי שכתוב קוד).
- **`www/`** - עותק של קבצי האפליקציה (`index.html`, `manifest.json` בגרסה מותאמת, `sw.js`, `icons/`) שממנו Capacitor בונה את שתי הפלטפורמות.
- **`android/`** - פרויקט Android Studio/Gradle מלא, נוצר אוטומטית. **ניתן לבנות מכל מערכת הפעלה** (כולל Windows/Linux/Mac) עם Android Studio.
- **`ios/`** - פרויקט Xcode, נוצר אוטומטית. ⚠️ **דורש Mac עם Xcode** להמשך - לא ניתן לבנות אפליקציית iOS ממחשב שאינו Mac.
- **`icons/`** בשורש הריפו - תוקן באג קיים: `manifest.json` הפנה ל-`icons/icon-*.png` אבל התיקיה לא הייתה קיימת (האייקונים היו רק בשורש). עכשיו זה עובד גם ב-PWA וגם באפליקציה.

---

## ⚠️ החלטה חד-פעמית: App ID

הגדרתי את מזהה האפליקציה כ-`com.eliranroffe.skipapp` (בקובץ `capacitor.config.json`). **זה משהו שאי אפשר לשנות אחרי שמעלים לחנות בפעם הראשונה** - אם תרצה מזהה אחר (למשל `com.skipapp.circle`), תגיד לי **לפני** שמעלים לחנויות ואשנה את זה בקוד.

---

## 🛠️ שלב הבא: התקנת כלים

### לאנדרואיד (אפשר על כל מחשב):
1. התקן [Android Studio](https://developer.android.com/studio)
2. שכפל (`git clone`) את הריפו למחשב שלך
3. הרץ `npm install`
4. הרץ `npm run open:android` - זה יפתח את הפרויקט ב-Android Studio
5. שם תוכל להריץ על אמולטור/מכשיר אמיתי, ולבנות APK/AAB לחתימה

### ל-iOS (**דורש Mac**):
1. התקן [Xcode](https://apps.apple.com/us/app/xcode/id497799835) (מ-App Store, חינם)
2. התקן [CocoaPods](https://cocoapods.org): `sudo gem install cocoapods`
3. שכפל את הריפו למחשב, הרץ `npm install`
4. בתוך `ios/App/`, הרץ `pod install` (זה לא רץ אוטומטית כי בניתי את זה מסביבת לינוקס בלי CocoaPods)
5. הרץ `npm run open:ios` - זה יפתח את הפרויקט ב-Xcode
6. שם תוכל להריץ בסימולטור, ולבנות ולחתום את האפליקציה

---

## 🔄 איך לעדכן את האפליקציה אחרי שינויים בקוד

`index.html` נשאר ה"מקור אמת" היחיד. אחרי כל שינוי בו:

```bash
npm run sync
```

זה מעתיק את הקובץ המעודכן לשני הפרויקטים הילידיים. **שים לב:** `manifest.json` **לא** מסונכרן אוטומטית, כי לגרסת ה-PWA (GitHub Pages) יש נתיבים אבסולוטיים (`/skip-app/...`) ולגרסת Capacitor יש נתיבים יחסיים - אם תרצה לשנות את שם האפליקציה/צבע/תיאור, צריך לערוך את שני קבצי ה-`manifest.json` בנפרד (`manifest.json` בשורש, ו-`www/manifest.json`).

---

## 🎨 אייקונים ומסך פתיחה (Splash Screen)

האייקונים הקיימים (`icon-512.png` וכו') הם ברזולוציה נמוכה יחסית לדרישות החנויות. לפני הגשה סופית כדאי:

1. ליצור אייקון מקור באיכות גבוהה (מומלץ **1024×1024px**, ללא שקיפות/alpha channel לאפל)
2. להתקין את הכלי הרשמי ליצירת כל הגדלים הנדרשים אוטומטית:
   ```bash
   npm install @capacitor/assets --save-dev
   npx capacitor-assets generate
   ```
   (דורש קובץ `assets/icon.png` בגודל 1024×1024 ו-`assets/splash.png` בגודל 2732×2732 בתיקיית `assets/` בשורש)

---

## ✅ רשימת דברים נדרשים לפני הגשה בפועל לחנויות

### חשבונות מפתחים (בתשלום, לא ניתן לעקוף):
- [ ] **Apple Developer Program** - $99/שנה (developer.apple.com)
- [ ] **Google Play Developer** - $25 חד-פעמי (play.google.com/console)

### תוכן נדרש לחנויות:
- [ ] **מדיניות פרטיות** (Privacy Policy) - חובה בשתי החנויות, במיוחד כי האפליקציה אוספת מידע (Firebase Auth + Firestore). צריך לינק לדף ציבורי.
- [ ] צילומי מסך (screenshots) בגדלים הנדרשים לכל חנות
- [ ] תיאור אפליקציה + מילות מפתח
- [ ] דירוג תוכן (Content Rating) - שאלון שממלאים בקונסולות

### דברים טכניים לבדוק לפני הגשה:
- [ ] **Firebase Authorized Domains** - ב-Firebase Console → Authentication → Settings → Authorized domains, ודא שהדומיין של האפליקציה הילידית מורשה (בדרך כלל לא נדרש שינוי כי אנחנו משתמשים ב-email/password ולא ב-OAuth מבוסס redirect, אבל שווה לבדוק אם תתקל בשגיאת auth בתוך האפליקציה הילידית)
- [ ] בדיקה שהאפליקציה עובדת אופליין/עם רשת חלשה (יש כבר Service Worker בסיסי)
- [ ] אפל דוחה לפעמים "עטיפות web דקות מדי" (guideline 4.2) - כדאי לוודא שהאפליקציה מרגישה שלמה ופונקציונלית, לא כמו אתר בתוך מסגרת

---

## 📞 סיכום זרימת העבודה

```
עריכת index.html (כאן, בסשן הזה)
        ↓
npm run sync  (מריצים על המחשב שלך אחרי שכפול הריפו)
        ↓
Android Studio (npm run open:android) → בניה → העלאה ל-Google Play
        ↓
Xcode על Mac (npm run open:ios) → pod install → בניה → העלאה ל-App Store
```

אני יכול להמשיך לפתח את `index.html` כאן כרגיל (פיצ'רים, תיקונים) - כל שינוי ידרוש ממך רק `npm run sync` מחדש בסביבה שלך ולבנות שוב.
