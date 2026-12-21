# تفعيل نظام تقييم وتوثيق الأسماء — Firebase

هذا الدليل خاص بمجموعات النظام الجديدة فقط. **لا تستبدل قواعد Firestore الحالية بالكامل**؛ الموقع الحالي يعتمد على مجموعات أخرى للمزامنة، واستبدال قواعدها دون مراجعتها قد يوقف الشجرة. أضف القواعد التالية إلى القواعد الحالية داخل:
`match /databases/{database}/documents {`

## 1) تفعيل تسجيل الدخول برقم الهاتف

1. افتح Firebase Console ثم Authentication → Sign-in method.
2. فعّل Phone كوسيلة تسجيل دخول.
3. افتح Authentication → Settings → Authorized domains وأضف نطاق GitHub Pages: `s01126331399-cpu.github.io`، وأي نطاق مخصص تستخدمه للموقع.
4. تأكد من السماح بإرسال رسائل SMS إلى مصر ضمن إعدادات الهاتف/سياسة SMS وحدود المشروع.
5. اختبر إرسال الرمز على رقم حقيقي قبل إعلان فتح التسجيل.

يستخدم الموقع Firebase Phone Authentication مع اختبار reCAPTCHA. رمز SMS يثبت السيطرة على رقم الموبايل فقط؛ لا يثبت وحده صحة الاسم أو النسب. راجع حدود إرسال الرسائل وأي متطلبات فوترة ظاهرة في مشروع Firebase قبل فتح التسجيل على نطاق واسع.

## 2) قواعد Firestore الإضافية

أضف الدوال التالية داخل `match /databases/{database}/documents`، قبل قواعد المجموعات:

```text
function nrSignedIn() {
  return request.auth != null && (
    request.auth.token.phone_number != null
    || request.auth.token.email_verified == true
  );
}
function nrMemberPath(personId) {
  return /databases/$(database)/documents/fazara_members/$(personId);
}
function nrUserPath(uid) {
  return /databases/$(database)/documents/fazara_review_users/$(uid);
}
function nrHasRole(roles) {
  return nrSignedIn()
    && exists(nrUserPath(request.auth.uid))
    && get(nrUserPath(request.auth.uid)).data.role in roles;
}
function nrReviewer() {
  return nrHasRole(['reviewer', 'admin']);
}
function nrAdmin() {
  return nrHasRole(['admin']);
}
function nrField(field) {
  return field in ['name', 'father', 'grandfather', 'lineage', 'branch', 'sources'];
}
```

ثم أضف كتل المجموعات التالية داخل نفس `match /databases/{database}/documents`:

```text
match /fazara_review_users/{uid} {
  allow read: if nrSignedIn() && (request.auth.uid == uid || nrReviewer());
  allow create: if request.auth != null
    && request.auth.token.phone_number != null
    && request.auth.uid == uid
    && request.resource.data.uid == request.auth.uid
    && request.resource.data.role == 'member'
    && request.resource.data.phoneVerified == true
    && request.resource.data.phoneNumber == request.auth.token.phone_number
    && request.resource.data.nameConfirmed == true
    && request.resource.data.fullName is string
    && request.resource.data.fullName.size() >= 7
    && request.resource.data.fullName.size() <= 150
    && request.resource.data.nameParts is list
    && request.resource.data.nameParts.size() in [4, 5]
    && request.resource.data.linkMode in ['self', 'father']
    && request.resource.data.treePersonId is string
    && request.resource.data.mappedPersonId == request.resource.data.treePersonId
    && request.resource.data.mappedPersonName is string
    && exists(nrMemberPath(request.resource.data.mappedPersonId))
    && get(nrMemberPath(request.resource.data.mappedPersonId)).data.name
      == request.resource.data.mappedPersonName
    && request.resource.data.keys().hasOnly([
      'uid', 'displayName', 'fullName', 'nameParts',
      'phoneNumber', 'phoneVerified', 'linkMode',
      'mappedPersonId', 'mappedPersonName', 'treePersonId',
      'fatherPersonId', 'nameConfirmed', 'role',
      'createdAt', 'createdAtIso'
    ]);
  allow update: if nrSignedIn()
    && request.auth.uid == uid
    && request.resource.data.role == resource.data.role
    && request.resource.data.diff(resource.data).affectedKeys()
      .hasOnly(['displayName', 'updatedAt']);
  allow delete: if false;
}

match /fazara_name_reviews/{reviewId} {
  allow read: if nrReviewer()
    || (nrSignedIn() && resource.data.reviewerUid == request.auth.uid);
  allow create: if nrSignedIn()
    && request.resource.data.reviewerUid == request.auth.uid
    && nrField(request.resource.data.fieldKey)
    && request.resource.data.vote in ['correct', 'incorrect', 'unsure', 'no_info']
    && reviewId == request.resource.data.personId + '__'
      + request.resource.data.fieldKey + '__' + request.auth.uid;
  allow update: if nrSignedIn()
    && resource.data.reviewerUid == request.auth.uid
    && request.resource.data.reviewerUid == request.auth.uid
    && request.resource.data.personId == resource.data.personId
    && request.resource.data.fieldKey == resource.data.fieldKey
    && nrField(request.resource.data.fieldKey)
    && request.resource.data.vote in ['correct', 'incorrect', 'unsure', 'no_info'];
  allow delete: if false;
}

match /fazara_name_evidence/{evidenceId} {
  allow create: if nrSignedIn()
    && request.resource.data.ownerUid == request.auth.uid
    && request.resource.data.personId is string
    && nrField(request.resource.data.fieldKey)
    && request.resource.data.title is string
    && request.resource.data.title.size() > 0
    && request.resource.data.title.size() <= 160;
  allow read: if nrSignedIn()
    && (resource.data.ownerUid == request.auth.uid || nrReviewer());
  allow update, delete: if false;
}

match /fazara_name_correction_requests/{requestId} {
  allow read: if nrSignedIn()
    && (resource.data.proposerUid == request.auth.uid || nrReviewer());
  allow create: if nrSignedIn()
    && request.resource.data.proposerUid == request.auth.uid
    && nrField(request.resource.data.fieldKey)
    && request.resource.data.status == 'pending'
    && requestId == request.resource.data.personId + '__'
      + request.resource.data.fieldKey + '__' + request.auth.uid;
  allow update: if nrSignedIn() && (
    (
      resource.data.proposerUid == request.auth.uid
      && resource.data.status in ['pending', 'rejected']
      && request.resource.data.proposerUid == request.auth.uid
      && request.resource.data.status in ['pending', 'withdrawn']
    )
    ||
    (
      nrAdmin()
      && request.resource.data.proposerUid == resource.data.proposerUid
      && request.resource.data.personId == resource.data.personId
      && request.resource.data.fieldKey == resource.data.fieldKey
      && request.resource.data.status in ['accepted', 'rejected']
    )
  );
  allow delete: if false;
}

match /fazara_name_review_status/{personId} {
  allow read: if nrSignedIn();
  allow create, update: if nrAdmin()
    && request.resource.data.personId == personId
    && request.resource.data.status in [
      'unreviewed', 'in_review', 'likely', 'verified', 'disputed'
    ];
  allow delete: if false;
}

match /fazara_name_review_audit/{eventId} {
  allow create: if nrSignedIn()
    && request.resource.data.actorUid == request.auth.uid;
  allow read: if nrReviewer();
  allow update, delete: if false;
}
```

## 3) قواعد Firebase Storage للملفات المرفقة

إذا كانت قواعد Storage موجودة، أضف الكتلة التالية داخل `service firebase.storage { match /b/{bucket}/o {`، ولا تستبدل بقية القواعد:

```text
function nrStorageSignedIn() {
  return request.auth != null && (
    request.auth.token.phone_number != null
    || request.auth.token.email_verified == true
  );
}
function nrStorageReviewer() {
  return nrStorageSignedIn()
    && firestore.exists(/databases/(default)/documents/fazara_review_users/$(request.auth.uid))
    && firestore.get(/databases/(default)/documents/fazara_review_users/$(request.auth.uid)).data.role
      in ['reviewer', 'admin'];
}
match /fazara-review-evidence/{uid}/{allPaths=**} {
  allow write: if nrStorageSignedIn()
    && request.auth.uid == uid
    && request.resource.size < 15 * 1024 * 1024
    && request.resource.contentType in [
      'application/pdf', 'image/jpeg', 'image/png', 'image/webp'
    ];
  allow read: if nrStorageSignedIn()
    && (request.auth.uid == uid || nrStorageReviewer());
}
```

الملف لا يحصل على رابط تنزيل عام؛ يقرأه الموقع من خلال جلسة Firebase الموثّقة وصلاحية المراجع.

## 4) تعيين أول مسؤول اعتماد

1. افتح الموقع بعد نشر التحديث، وأنشئ حسابًا برقم موبايلك، واكتب اسمك الرباعي أو الخماسي واربطه بسجلك أو بسجل والدك في الخريطة.
2. أكّد رمز SMS ثم سجّل الدخول. سيُنشأ مستند الحساب تلقائيًا في `fazara_review_users`.
3. افتح Firestore Database ثم مجموعة `fazara_review_users`.
4. افتح المستند الذي يحمل معرّف حسابك، وغيّر حقل `role` من `member` إلى `admin`.
5. أعد تسجيل الدخول. سيظهر لك زر «لوحة التقييمات» وصلاحية اعتماد التصحيحات والحالات.

لإضافة مراجع آخر، اطلب منه التسجيل والتحقق برقم هاتفه وربط اسمه أو اسم والده بسجل في الخريطة، ثم غيّر قيمة `role` في مستنده إلى `reviewer`. لا تمنح هذه الصلاحية بمجرد إدخال الاسم أو الهاتف.

## 5) المجموعات التي ينشئها النظام

- `fazara_review_users`: حسابات المراجعين وأدوارهم.
- `fazara_name_reviews`: تقييم واحد لكل حساب ولكل محور ولكل فرد؛ العضو يرى تقييماته هو فقط، والمراجع يرى سجل المحور للمراجعة.
- `fazara_name_evidence`: بيانات الأدلة وموضع الملف الخاص في Storage.
- `fazara_name_correction_requests`: طلبات التصحيح وحالتها.
- `fazara_name_review_status`: حالة المراجعة الرسمية التي يحددها المسؤول.
- `fazara_name_review_audit`: سجل تدقيق مستقل للأحداث.

## تنبيهات مهمة

- تأكيد SMS يثبت أن المستخدم يسيطر على رقم الهاتف فقط؛ ولا يثبت أنه من القبيلة أو أن لديه معرفة بالنسب. اختيار الاسم أو الأب من الخريطة والإقرار بصحة الاسم بيانات يصرّح بها المستخدم، ويجب التحقق منها إداريًا عند الحاجة. ترقية الحساب إلى مراجع أو مسؤول يجب أن تتم بعد التحقق الإداري من صاحبه.
- يُطلب من العضو اسم من أربعة أو خمسة أجزاء، كما يُطلب منه اختيار سجل موجود في الخريطة: سجله هو أو سجل والده. إذا كان السجل المختار غير صحيح، لا تُكمل التسجيل قبل التصحيح الإداري.
- إذا رُفض طلب تصحيح، يستطيع صاحبه تقديم الطلب مرة أخرى بعد استكمال الدليل؛ أما الطلب المقبول فلا يُعاد فتحه من العضو.
- لا تغيّر هذه المجموعات أي سجل في `fazara_members` بمجرد التصويت.
- اعتماد اقتراح الاسم أو الأب قد يطبّق التغيير على سجل الشجرة إذا كان الربط واضحًا وفريدًا. أما المحاور التي لا يقابلها حقل مستقل في بنية الشجرة فتُعتمد كمقترح للمراجعة اليدوية.
- يجب فحص قواعد Firestore وStorage الحالية قبل نشر القواعد المدمجة. هذا الملف يضيف قواعد للمجموعات الجديدة فقط ولا يحتوي على بديل كامل لقواعد الموقع الحالية.
- رفع الملفات يحتاج أن تكون Firebase Storage مفعّلة للمشروع. إذا لم تكن مفعّلة، تظل التقييمات والتعليقات النصية متاحة بعد تفعيل قواعد Firestore.
