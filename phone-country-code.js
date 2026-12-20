(() => {
  'use strict';

  // International calling prefixes for countries and commonly selected territories.
  // Egypt is deliberately first and is the default for every new phone field.
  const COUNTRY_ROWS = `EG|مصر|20|🇪🇬
AF|أفغانستان|93|🇦🇫
AL|ألبانيا|355|🇦🇱
DZ|الجزائر|213|🇩🇿
AS|ساموا الأمريكية|1684|🇦🇸
AD|أندورا|376|🇦🇩
AO|أنغولا|244|🇦🇴
AI|أنغويلا|1264|🇦🇮
AG|أنتيغوا وبربودا|1268|🇦🇬
AR|الأرجنتين|54|🇦🇷
AM|أرمينيا|374|🇦🇲
AW|أروبا|297|🇦🇼
AU|أستراليا|61|🇦🇺
AT|النمسا|43|🇦🇹
AZ|أذربيجان|994|🇦🇿
BS|الباهاما|1242|🇧🇸
BH|البحرين|973|🇧🇭
BD|بنغلاديش|880|🇧🇩
BB|بربادوس|1246|🇧🇧
BY|بيلاروس|375|🇧🇾
BE|بلجيكا|32|🇧🇪
BZ|بليز|501|🇧🇿
BJ|بنين|229|🇧🇯
BM|برمودا|1441|🇧🇲
BT|بوتان|975|🇧🇹
BO|بوليفيا|591|🇧🇴
BA|البوسنة والهرسك|387|🇧🇦
BW|بوتسوانا|267|🇧🇼
BR|البرازيل|55|🇧🇷
IO|إقليم المحيط الهندي البريطاني|246|🇮🇴
VG|جزر العذراء البريطانية|1284|🇻🇬
BN|بروناي|673|🇧🇳
BG|بلغاريا|359|🇧🇬
BF|بوركينا فاسو|226|🇧🇫
BI|بوروندي|257|🇧🇮
KH|كمبوديا|855|🇰🇭
CM|الكاميرون|237|🇨🇲
CA|كندا|1|🇨🇦
CV|الرأس الأخضر|238|🇨🇻
KY|جزر كايمان|1345|🇰🇾
CF|جمهورية أفريقيا الوسطى|236|🇨🇫
TD|تشاد|235|🇹🇩
CL|تشيلي|56|🇨🇱
CN|الصين|86|🇨🇳
CX|جزيرة كريسماس|61|🇨🇽
CC|جزر كوكوس|61|🇨🇨
CO|كولومبيا|57|🇨🇴
KM|جزر القمر|269|🇰🇲
CG|الكونغو|242|🇨🇬
CD|الكونغو الديمقراطية|243|🇨🇩
CK|جزر كوك|682|🇨🇰
CR|كوستاريكا|506|🇨🇷
CI|ساحل العاج|225|🇨🇮
HR|كرواتيا|385|🇭🇷
CU|كوبا|53|🇨🇺
CW|كوراساو|599|🇨🇼
CY|قبرص|357|🇨🇾
CZ|التشيك|420|🇨🇿
DK|الدنمارك|45|🇩🇰
DJ|جيبوتي|253|🇩🇯
DM|دومينيكا|1767|🇩🇲
DO|جمهورية الدومينيكان|1809|🇩🇴
EC|الإكوادور|593|🇪🇨
SV|السلفادور|503|🇸🇻
GQ|غينيا الاستوائية|240|🇬🇶
ER|إريتريا|291|🇪🇷
EE|إستونيا|372|🇪🇪
SZ|إسواتيني|268|🇸🇿
ET|إثيوبيا|251|🇪🇹
FK|جزر فوكلاند|500|🇫🇰
FO|جزر فارو|298|🇫🇴
FJ|فيجي|679|🇫🇯
FI|فنلندا|358|🇫🇮
FR|فرنسا|33|🇫🇷
GF|غويانا الفرنسية|594|🇬🇫
PF|بولينيزيا الفرنسية|689|🇵🇫
GA|الغابون|241|🇬🇦
GM|غامبيا|220|🇬🇲
GE|جورجيا|995|🇬🇪
DE|ألمانيا|49|🇩🇪
GH|غانا|233|🇬🇭
GI|جبل طارق|350|🇬🇮
GR|اليونان|30|🇬🇷
GL|جرينلاند|299|🇬🇱
GD|غرينادا|1473|🇬🇩
GP|غوادلوب|590|🇬🇵
GU|غوام|1671|🇬🇺
GT|غواتيمالا|502|🇬🇹
GG|غيرنزي|44|🇬🇬
GN|غينيا|224|🇬🇳
GW|غينيا بيساو|245|🇬🇼
GY|غيانا|592|🇬🇾
HT|هايتي|509|🇭🇹
HN|هندوراس|504|🇭🇳
HK|هونغ كونغ|852|🇭🇰
HU|المجر|36|🇭🇺
IS|آيسلندا|354|🇮🇸
IN|الهند|91|🇮🇳
ID|إندونيسيا|62|🇮🇩
IR|إيران|98|🇮🇷
IQ|العراق|964|🇮🇶
IE|أيرلندا|353|🇮🇪
IM|جزيرة مان|44|🇮🇲
IL|إسرائيل|972|🇮🇱
IT|إيطاليا|39|🇮🇹
JM|جامايكا|1876|🇯🇲
JP|اليابان|81|🇯🇵
JE|جيرزي|44|🇯🇪
JO|الأردن|962|🇯🇴
KZ|كازاخستان|7|🇰🇿
KE|كينيا|254|🇰🇪
KI|كيريباتي|686|🇰🇮
KP|كوريا الشمالية|850|🇰🇵
KR|كوريا الجنوبية|82|🇰🇷
KW|الكويت|965|🇰🇼
KG|قيرغيزستان|996|🇰🇬
LA|لاوس|856|🇱🇦
LV|لاتفيا|371|🇱🇻
LB|لبنان|961|🇱🇧
LS|ليسوتو|266|🇱🇸
LR|ليبيريا|231|🇱🇷
LY|ليبيا|218|🇱🇾
LI|ليختنشتاين|423|🇱🇮
LT|ليتوانيا|370|🇱🇹
LU|لوكسمبورغ|352|🇱🇺
MO|ماكاو|853|🇲🇴
MG|مدغشقر|261|🇲🇬
MW|ملاوي|265|🇲🇼
MY|ماليزيا|60|🇲🇾
MV|جزر المالديف|960|🇲🇻
ML|مالي|223|🇲🇱
MT|مالطا|356|🇲🇹
MH|جزر مارشال|692|🇲🇭
MQ|مارتينيك|596|🇲🇶
MR|موريتانيا|222|🇲🇷
MU|موريشيوس|230|🇲🇺
YT|مايوت|262|🇾🇹
MX|المكسيك|52|🇲🇽
FM|ميكرونيزيا|691|🇫🇲
MD|مولدوفا|373|🇲🇩
MC|موناكو|377|🇲🇨
MN|منغوليا|976|🇲🇳
ME|الجبل الأسود|382|🇲🇪
MS|مونتسرات|1664|🇲🇸
MA|المغرب|212|🇲🇦
MZ|موزمبيق|258|🇲🇿
MM|ميانمار|95|🇲🇲
NA|ناميبيا|264|🇳🇦
NR|ناورو|674|🇳🇷
NP|نيبال|977|🇳🇵
NL|هولندا|31|🇳🇱
NC|كاليدونيا الجديدة|687|🇳🇨
NZ|نيوزيلندا|64|🇳🇿
NI|نيكاراغوا|505|🇳🇮
NE|النيجر|227|🇳🇪
NG|نيجيريا|234|🇳🇬
NU|نيوي|683|🇳🇺
NF|جزيرة نورفولك|672|🇳🇫
MK|مقدونيا الشمالية|389|🇲🇰
MP|جزر ماريانا الشمالية|1670|🇲🇵
NO|النرويج|47|🇳🇴
OM|عُمان|968|🇴🇲
PK|باكستان|92|🇵🇰
PW|بالاو|680|🇵🇼
PS|فلسطين|970|🇵🇸
PA|بنما|507|🇵🇦
PG|بابوا غينيا الجديدة|675|🇵🇬
PY|باراغواي|595|🇵🇾
PE|بيرو|51|🇵🇪
PH|الفلبين|63|🇵🇭
PL|بولندا|48|🇵🇱
PT|البرتغال|351|🇵🇹
PR|بورتوريكو|1787|🇵🇷
QA|قطر|974|🇶🇦
RE|ريونيون|262|🇷🇪
RO|رومانيا|40|🇷🇴
RU|روسيا|7|🇷🇺
RW|رواندا|250|🇷🇼
BL|سان بارتليمي|590|🇧🇱
SH|سانت هيلينا|290|🇸🇭
KN|سانت كيتس ونيفيس|1869|🇰🇳
LC|سانت لوسيا|1758|🇱🇨
MF|سان مارتن الفرنسية|590|🇲🇫
PM|سان بيير وميكلون|508|🇵🇲
VC|سانت فنسنت والغرينادين|1784|🇻🇨
WS|ساموا|685|🇼🇸
SM|سان مارينو|378|🇸🇲
ST|ساو تومي وبرينسيب|239|🇸🇹
SA|السعودية|966|🇸🇦
SN|السنغال|221|🇸🇳
RS|صربيا|381|🇷🇸
SC|سيشل|248|🇸🇨
SL|سيراليون|232|🇸🇱
SG|سنغافورة|65|🇸🇬
SX|سينت مارتن|1721|🇸🇽
SK|سلوفاكيا|421|🇸🇰
SI|سلوفينيا|386|🇸🇮
SB|جزر سليمان|677|🇸🇧
SO|الصومال|252|🇸🇴
ZA|جنوب أفريقيا|27|🇿🇦
SS|جنوب السودان|211|🇸🇸
ES|إسبانيا|34|🇪🇸
LK|سريلانكا|94|🇱🇰
SD|السودان|249|🇸🇩
SR|سورينام|597|🇸🇷
SJ|سفالبارد ويان ماين|47|🇸🇯
SE|السويد|46|🇸🇪
CH|سويسرا|41|🇨🇭
SY|سوريا|963|🇸🇾
TW|تايوان|886|🇹🇼
TJ|طاجيكستان|992|🇹🇯
TZ|تنزانيا|255|🇹🇿
TH|تايلاند|66|🇹🇭
TL|تيمور الشرقية|670|🇹🇱
TG|توغو|228|🇹🇬
TK|توكيلاو|690|🇹🇰
TO|تونغا|676|🇹🇴
TT|ترينيداد وتوباغو|1868|🇹🇹
TN|تونس|216|🇹🇳
TR|تركيا|90|🇹🇷
TM|تركمانستان|993|🇹🇲
TC|جزر توركس وكايكوس|1649|🇹🇨
TV|توفالو|688|🇹🇻
VI|جزر العذراء الأمريكية|1340|🇻🇮
UG|أوغندا|256|🇺🇬
UA|أوكرانيا|380|🇺🇦
AE|الإمارات العربية المتحدة|971|🇦🇪
GB|المملكة المتحدة|44|🇬🇧
US|الولايات المتحدة|1|🇺🇸
UY|أوروغواي|598|🇺🇾
UZ|أوزبكستان|998|🇺🇿
VU|فانواتو|678|🇻🇺
VA|الفاتيكان|39|🇻🇦
VE|فنزويلا|58|🇻🇪
VN|فيتنام|84|🇻🇳
WF|واليس وفوتونا|681|🇼🇫
EH|الصحراء الغربية|212|🇪🇭
YE|اليمن|967|🇾🇪
ZM|زامبيا|260|🇿🇲
ZW|زيمبابوي|263|🇿🇼
XK|كوسوفو|383|🇽🇰
BQ|الجزر الكاريبية الهولندية|599|🇧🇶
AQ|أنتاركتيكا|672|🇦🇶`;
  const COUNTRIES = COUNTRY_ROWS.split(/\n/).map(row => {
    const [iso, name, dial, flag] = row.split('|');
    return { iso, name, dial, flag };
  });
  const BY_ISO = new Map(COUNTRIES.map(country => [country.iso, country]));
  const PREFIX_PRIORITY = ['EG','US','GB','RU','AU','IT','NO','FI','FR','NL','CA'];
  const PREFIX_RANK = new Map(PREFIX_PRIORITY.map((iso, index) => [iso, index]));
  const SORTED_BY_PREFIX = [...COUNTRIES].sort((a, b) =>
    (b.dial.length - a.dial.length) ||
    ((PREFIX_RANK.get(a.iso) ?? 999) - (PREFIX_RANK.get(b.iso) ?? 999))
  );

  function findCountryByInternationalDigits(digits) {
    return SORTED_BY_PREFIX.find(country => digits.startsWith(country.dial)) || null;
  }

  function countryOptionsHtml() {
    return COUNTRIES.map(country =>
      '<option value="' + country.iso + '">' +
      country.flag + ' ' + country.name + ' (+' + country.dial + ')' +
      '</option>'
    ).join('');
  }

  function normalizeCountrySearch(value) {
    return String(value || '')
      .toLocaleLowerCase('ar')
      .normalize('NFKD')
      .replace(/[\\u064B-\\u065F\\u0670]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .trim();
  }

  function createCountryPicker(select, initialCountry) {
    const picker = document.createElement('div');
    picker.className = 'phone-country-picker';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'phone-country-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', 'اختيار الدولة وكود الاتصال');

    const menu = document.createElement('div');
    menu.className = 'phone-country-menu';
    menu.hidden = true;

    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'phone-country-search';
    search.placeholder = 'ابحث عن الدولة أو الكود...';
    search.setAttribute('aria-label', 'ابحث عن الدولة أو كود الاتصال');
    search.setAttribute('autocomplete', 'off');
    search.setAttribute('dir', 'auto');

    const results = document.createElement('div');
    results.className = 'phone-country-results';
    results.setAttribute('role', 'listbox');

    menu.append(search, results);
    picker.append(trigger, menu);

    function setSelectedCountry(country) {
      if (!country) return;
      trigger.textContent = country.flag + ' ' + country.name + ' (+' + country.dial + ')';
      trigger.title = country.name + ' (+' + country.dial + ')';
      trigger.setAttribute('aria-label', country.name + '، كود الاتصال +' + country.dial);
    }

    function closePicker() {
      picker.classList.remove('is-open');
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
    }

    function chooseCountry(country) {
      if (!country) return;
      select.value = country.iso;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      setSelectedCountry(country);
      search.value = '';
      closePicker();
      trigger.focus({ preventScroll: true });
    }

    function renderResults() {
      const query = normalizeCountrySearch(search.value);
      const digits = query.replace(/[^0-9]/g, '');
      const matches = COUNTRIES.filter(country => {
        if (!query) return true;
        const name = normalizeCountrySearch(country.name);
        const iso = country.iso.toLowerCase();
        const dial = country.dial;
        return name.includes(query) ||
          iso.includes(query) ||
          ('+' + dial).includes(query) ||
          (!!digits && dial.includes(digits));
      });

      results.replaceChildren();
      if (!matches.length) {
        const empty = document.createElement('div');
        empty.className = 'phone-country-empty';
        empty.textContent = 'لا توجد دولة مطابقة';
        results.appendChild(empty);
        return;
      }

      matches.forEach(country => {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'phone-country-option';
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(select.value === country.iso));
        option.textContent = country.flag + ' ' + country.name + ' (+' + country.dial + ')';
        option.addEventListener('click', () => chooseCountry(country));
        results.appendChild(option);
      });
    }

    trigger.addEventListener('click', () => {
      const opening = menu.hidden;
      menu.hidden = !opening;
      picker.classList.toggle('is-open', opening);
      trigger.setAttribute('aria-expanded', String(opening));
      if (opening) {
        renderResults();
        search.focus({ preventScroll: true });
      } else {
        search.value = '';
      }
    });

    search.addEventListener('input', renderResults);
    search.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePicker();
        trigger.focus({ preventScroll: true });
      } else if (event.key === 'Enter') {
        const first = results.querySelector('.phone-country-option');
        if (first) {
          event.preventDefault();
          first.click();
        }
      } else if (event.key === 'ArrowDown') {
        const first = results.querySelector('.phone-country-option');
        if (first) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    results.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePicker();
        trigger.focus({ preventScroll: true });
      } else if (event.key === 'ArrowUp' && event.target === results.firstElementChild) {
        event.preventDefault();
        search.focus({ preventScroll: true });
      }
    });

    document.addEventListener('click', event => {
      if (!picker.contains(event.target)) closePicker();
    });

    select.addEventListener('change', () => {
      setSelectedCountry(BY_ISO.get(select.value));
      results.querySelectorAll('.phone-country-option').forEach(option => {
        option.setAttribute('aria-selected', String(option.textContent === trigger.textContent));
      });
    });

    setSelectedCountry(initialCountry);
    return picker;
  }

  function stripInternationalPrefix(value, country) {
    let digits = String(value || '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (country && digits.startsWith(country.dial)) digits = digits.slice(country.dial.length);
    if (digits.startsWith('0')) digits = digits.slice(1);
    return digits;
  }

  function detectAndSelectCountry(input, select) {
    const source = String(input.value || '').trim();
    if (!source) return;
    const digits = source.replace(/\D/g, '');
    if (!(source.startsWith('+') || source.startsWith('00'))) return;
    const normalizedDigits = source.startsWith('00') ? digits.slice(2) : digits;
    const match = findCountryByInternationalDigits(normalizedDigits);
    if (match) {
      select.value = match.iso;
      input.dataset.appliedDial = match.dial;
    }
  }

  function normalizePhoneCountryCode(value, selectedDial = '20') {
    const source = String(value ?? '').trim();
    if (!source) return '';
    let digits = source.replace(/\D/g, '');
    if (!digits) return '';

    if (source.startsWith('+') || source.startsWith('00')) {
      if (source.startsWith('00')) digits = digits.slice(2);
      const matched = findCountryByInternationalDigits(digits);
      if (matched && digits.startsWith(matched.dial + '0')) {
        digits = matched.dial + digits.slice(matched.dial.length + 1);
      }
      return '+' + digits;
    }

    const dial = String(selectedDial || '20').replace(/\D/g, '') || '20';
    if (digits.startsWith(dial) && digits.length > dial.length + 5) {
      let national = digits.slice(dial.length);
      if (national.startsWith('0')) national = national.slice(1);
      return '+' + dial + national;
    }

    // Strip the national trunk prefix (usually 0) before adding the selected country code.
    if (digits.startsWith('0')) digits = digits.slice(1);
    return '+' + dial + digits;
  }

  function normalizeInput(input) {
    if (!input || input.tagName !== 'INPUT' || input.type !== 'tel') return '';
    const select = input.closest('.phone-country-field')?.querySelector('.phone-country-select');
    const country = select ? BY_ISO.get(select.value) : BY_ISO.get('EG');
    const dial = country?.dial || '20';
    const normalized = normalizePhoneCountryCode(input.value, dial);
    if (normalized) {
      input.value = normalized;
      const matched = findCountryByInternationalDigits(normalized.replace(/\D/g, ''));
      if (matched && (normalized.startsWith('+') || matched.dial === dial)) {
        if (select) select.value = matched.iso;
        input.dataset.appliedDial = matched.dial;
      }
    }
    input.dataset.countryCode = select?.value || 'EG';
    return normalized;
  }

  function decoratePhoneInput(input) {
    if (!input || input.dataset.countryPickerReady === '1') return;
    const parent = input.parentElement;
    if (!parent) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'phone-country-field';
    wrapper.dir = 'ltr';

    const select = document.createElement('select');
    select.className = 'phone-country-select phone-country-native-select';
    select.setAttribute('aria-label', 'الدولة وكود الاتصال');
    select.title = 'اختر الدولة وكود الاتصال';
    select.innerHTML = countryOptionsHtml();
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');

    const existing = String(input.value || '').trim();
    const tempDigits = existing.replace(/\D/g, '');
    let initialCountry = BY_ISO.get('EG');
    if (existing.startsWith('+') || existing.startsWith('00')) {
      initialCountry = findCountryByInternationalDigits(existing.startsWith('00') ? tempDigits.slice(2) : tempDigits) || initialCountry;
    }
    select.value = initialCountry.iso;

    const countryPicker = createCountryPicker(select, initialCountry);
    parent.insertBefore(wrapper, input);
    wrapper.append(countryPicker, select, input);

    input.dataset.countryPickerReady = '1';
    input.dataset.appliedDial = initialCountry.dial;
    input.setAttribute('inputmode', 'tel');
    input.setAttribute('autocomplete', input.getAttribute('autocomplete') || 'tel-national');
    input.setAttribute('dir', 'ltr');
    input.setAttribute('placeholder', 'أدخل الرقم المحلي');
    if (existing.startsWith('+') || existing.startsWith('00')) detectAndSelectCountry(input, select);

    select.addEventListener('change', () => {
      const previousDial = input.dataset.appliedDial || '20';
      const nextCountry = BY_ISO.get(select.value) || BY_ISO.get('EG');
      const current = String(input.value || '').trim();
      if (current.startsWith('+') || current.startsWith('00')) {
        let digits = current.replace(/\D/g, '');
        if (current.startsWith('00')) digits = digits.slice(2);
        const previous = SORTED_BY_PREFIX.find(country => digits.startsWith(country.dial)) ||
          COUNTRIES.find(country => country.dial === previousDial);
        if (previous && digits.startsWith(previous.dial)) {
          digits = digits.slice(previous.dial.length);
          if (digits.startsWith('0')) digits = digits.slice(1);
          input.value = digits;
        }
      }
      input.dataset.appliedDial = nextCountry.dial;
      input.dataset.countryCode = nextCountry.iso;
      input.focus({ preventScroll: true });
    });
  }

  function scan(root = document) {
    if (root.matches?.('input[type="tel"]')) decoratePhoneInput(root);
    root.querySelectorAll?.('input[type="tel"]').forEach(decoratePhoneInput);
  }

  scan();
  const observer = new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(node => {
      if (node.nodeType === 1) scan(node);
    }));
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener('focusout', event => normalizeInput(event.target), true);
  document.addEventListener('submit', event => {
    event.target.querySelectorAll?.('input[type="tel"]').forEach(normalizeInput);
  }, true);
  document.addEventListener('click', event => {
    if (event.target.closest?.('#obEnterBtn')) normalizeInput(document.getElementById('obPhone'));
  }, true);
  document.addEventListener('change', event => {
    if (event.target.matches?.('input[type="tel"]')) normalizeInput(event.target);
  }, true);

  window.normalizePhoneCountryCode = normalizePhoneCountryCode;
  window.phoneCountries = COUNTRIES.map(({ iso, name, dial, flag }) => ({ iso, name, dial, flag }));
})();
