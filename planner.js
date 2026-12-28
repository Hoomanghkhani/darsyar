import {state,save} from './data.js'
import {$,$$,icon,fa,esc,go,toast,modal} from './ui.js'

const DAY_MS=24*60*60*1000
const KONKOOR_ISO='2027-05-06'

export const ALL_SUBJECTS=[
  'مبانی برنامه‌سازی',
  'ساختمان داده و طراحی الگوریتم',
  'سیستم‌عامل',
  'مدار منطقی',
  'معماری کامپیوتر',
  'پایگاه داده',
  'شبکه‌های کامپیوتری',
  'هوش مصنوعی',
  'مهندسی نرم‌افزار',
  'نظریه زبان‌ها و ماشین‌ها',
  'اصول و مبانی مدیریت',
  'ریاضیات گسسته',
  'آمار و احتمال مهندسی',
  'ریاضی عمومی',
  'جبر خطی',
  'زبان انگلیسی'
]

// Konkoor Arshad 1406 priority matrix per track (1=حیاتی ضریب ۴, 2=مهم رتبه‌ساز, 3=تکمیلی کم‌ضرر)
const SUBJECT_META={
  'مبانی برنامه‌سازی':{both:1,ce:1,it:1,weight:'ضریب ۴ مشترک',note:'پایهٔ مشترک ساختمان داده و الگوریتم'},
  'ساختمان داده و طراحی الگوریتم':{both:1,ce:1,it:1,weight:'ضریب ۴ مشترک',note:'بیشترین سهم سؤال و تراز در هر دو رشته'},
  'سیستم‌عامل':{both:1,ce:1,it:1,weight:'ضریب ۴ مشترک',note:'پرتکرار و مستقیم با تست‌های استاندارد'},
  'مدار منطقی':{both:1,ce:1,it:3,weight:'ضریب ۴ (۱۲۷۷)',note:'در کامپیوتر حیاتی، در IT بدون ضریب مستقیم'},
  'معماری کامپیوتر':{both:1,ce:1,it:3,weight:'ضریب ۴ (۱۲۷۷)',note:'در کامپیوتر حیاتی، در IT قابل چشم‌پوشی'},
  'پایگاه داده':{both:1,ce:1,it:1,weight:'ضریب ۴ مشترک',note:'پربازده و قابل درصد بالا در زمان کم'},
  'شبکه‌های کامپیوتری':{both:1,ce:1,it:1,weight:'ضریب ۴ مشترک',note:'ستون اصلی هر دو کنکور کامپیوتر و IT'},
  'هوش مصنوعی':{both:1,ce:1,it:1,weight:'ضریب ۴/۲ تخصصی',note:'شامل جستجو، منطق و یادگیری ماشین'},
  'مهندسی نرم‌افزار':{both:2,ce:2,it:1,weight:'ضریب ۴ (۱۲۷۶) / ۲ (۱۲۷۷)',note:'در IT حیاتی، در کامپیوتر رتبه‌ساز'},
  'نظریه زبان‌ها و ماشین‌ها':{both:2,ce:2,it:3,weight:'ضریب ۴/۲ (۱۲۷۷)',note:'رتبه‌ساز کامپیوتر؛ در IT کم‌ضرر'},
  'اصول و مبانی مدیریت':{both:2,ce:3,it:1,weight:'ضریب ۲ اختصاصی IT',note:'تست‌های پرتکرار و ساده برای قبولی IT'},
  'ریاضیات گسسته':{both:2,ce:2,it:2,weight:'ضریب ۲ پایه',note:'گراف و ترکیبیات همپوشان با الگوریتم'},
  'آمار و احتمال مهندسی':{both:2,ce:2,it:2,weight:'ضریب ۲ پایه',note:'قابل درصد گرفتن با تمرین تیپ‌های پرتکرار'},
  'ریاضی عمومی':{both:3,ce:3,it:3,weight:'ضریب ۲ (حجیم)',note:'در کمبود وقت، فصل‌های پرتکرار را بخوان یا رد کن'},
  'جبر خطی':{both:3,ce:3,it:3,weight:'ضریب ۲ (محدود)',note:'فقط در صورت رسیدن به بودجه؛ آسیب حذف پایین'},
  'زبان انگلیسی':{both:3,ce:3,it:3,weight:'ضریب ۲ (مترویی)',note:'فقط در مسیر و مترو بدون گرفتن وقت دروس تخصصی'}
}

const PHASES=[
  {id:1,title:'فاز ۱ · پی‌ریزی ستون‌های مشترک',range:'هفته ۱ تا ۵',weeks:[1,5],desc:'تسلط بر C++، سیستم‌عامل، ساختمان داده، مدار منطقی و شروع گسسته'},
  {id:2,title:'فاز ۲ · تکمیل تخصصی‌های سنگین',range:'هفته ۶ تا ۱۰',weeks:[6,10],desc:'معماری کامپیوتر، الگوریتم پیشرفته، پایگاه داده، شبکه‌ها و آمار'},
  {id:3,title:'فاز ۳ · تخصصی‌های رتبه‌ساز و پوشش IT',range:'هفته ۱۱ تا ۱۴',weeks:[11,14],desc:'هوش مصنوعی و ML، مهندسی نرم‌افزار، نظریه زبان‌ها، مدیریت و ریاضی ۲'},
  {id:4,title:'فاز ۴ · جمع‌بندی فصل‌به‌فصل و جبر خطی',range:'هفته ۱۵ تا ۱۶',weeks:[15,16],desc:'بستن دفترچه غلط‌ها، مرور جامع دروس ضریب ۴ و جمع‌بندی تکمیلی'},
  {id:5,title:'فاز ۵ · شبیه‌سازی کنکورهای واقعی',range:'هفته ۱۷ تا ۱۹',weeks:[17,19],desc:'آزمون‌های کامل ۱۴۰۰ تا ۱۴۰۵ در شرایط واقعی + تحلیل کامل پاسخ‌برگ'}
]

// Compact curriculum bank: [id, dayOffset, subject, title, slot, minutes, basePrio(optional), target(optional)]
// Covers all 16 subjects + per-subject spaced-repetition flashcard missions + full mock exams across 19 weeks (days 0..130)
const fcTarget=sub=>`#flashcards/${encodeURIComponent(sub)}`
const RAW_MISSIONS=[
  // --- WEEK 1 (days 0..6): C++ + OS + 504 Metro ---
  ['w01_cpp_1',0,'مبانی برنامه‌سازی','فصل ۱ C++: انواع داده، عملگرها و اولویت + تبدیل نوع','deep',75,1],
  ['w01_fc_1',0,'مبانی برنامه‌سازی','فلش‌کارت مترو: مرور نکات C++ (فصل ۱)','metro',20,1,fcTarget('مبانی برنامه‌سازی')],
  ['w01_eng_1',0,'زبان انگلیسی','فلش‌کارت مترو: واژگان ۵۰۴ و ترفندهای درک مطلب (سری ۱)','metro',20,3,fcTarget('زبان انگلیسی')],
  ['w01_cpp_2',1,'مبانی برنامه‌سازی','فصل ۲ C++: شرط‌های if/switch، حلقه‌ها و شورت‌سیرکت + تست','deep',75,1],
  ['w01_os_1',1,'سیستم‌عامل','فصل ۱ سیستم‌عامل: مفاهیم پایه، وقفه و ساختار هسته','deep',60,1],
  ['w01_cpp_3',2,'مبانی برنامه‌سازی','فصل ۳ C++: توابع، بازگشت (Recursion) و حوزهٔ متغیرها','deep',75,1],
  ['w01_eng_2',2,'زبان انگلیسی','مرور ۵۰۴ درس ۲ و درک مطلب کوتاه تخصصی','metro',20,3],
  ['w01_os_2',3,'سیستم‌عامل','فصل ۲ و ۳ سیستم‌عامل: فرآیندها، نخ‌ها و حالت‌های فرآیند','deep',75,1],
  ['w01_fc_2',3,'مبانی برنامه‌سازی','فلش‌کارت مترو: تثبیت C++ (فصل ۱ و ۲ + دام‌های عملگرها)','metro',20,1,fcTarget('مبانی برنامه‌سازی')],
  ['w01_cpp_4',4,'مبانی برنامه‌سازی','فصل ۴ C++: آرایه‌ها، رشته‌ها و اشاره‌گرها (بسیار پرتست)','deep',90,1],
  ['w01_os_3',5,'سیستم‌عامل','زمان‌بندی CPU: الگوریتم‌های FCFS، SJF، RR و تست کنکوری','deep',90,1],
  ['w01_fc_os1',5,'سیستم‌عامل','فلش‌کارت مترو: نکات فرآیندها، نخ‌ها و زمان‌بندی CPU','metro',20,1,fcTarget('سیستم‌عامل')],
  ['w01_rev_1',6,'مبانی برنامه‌سازی','مرور هفتهٔ اول و حل ۱۰ تست زمان‌دار C++ و OS','exam',60,1],

  // --- WEEK 2 (days 7..13): C++ OOP + OS Sync + Discrete ---
  ['w02_cpp_5',7,'مبانی برنامه‌سازی','ساختارها، کلاس‌ها، سازنده/مخرب و ارث‌بری در C++','deep',75,1],
  ['w02_eng_3',7,'زبان انگلیسی','۵۰۴ درس ۳ + ۱۰ لغت تخصصی کامپیوتر در مترو','metro',20,3,fcTarget('زبان انگلیسی')],
  ['w02_os_4',8,'سیستم‌عامل','همگام‌سازی فرآیندها: سمافور، ناحیه بحرانی و مسائل کلاسیک','deep',90,1],
  ['w02_dm_1',9,'ریاضیات گسسته','منطق گزاره‌ای، سورها و روش‌های اثبات و استقرا','deep',60,2],
  ['w02_cpp_6',10,'مبانی برنامه‌سازی','توابع مجازی، چندریختی و حل تست‌های جامع C++ ارشد','deep',75,1],
  ['w02_fc_3',10,'مبانی برنامه‌سازی','فلش‌کارت مترو: اشاره‌گرها، virtual، دوست و شی‌گرایی C++','metro',20,1,fcTarget('مبانی برنامه‌سازی')],
  ['w02_os_5',11,'سیستم‌عامل','بن‌بست (Deadlock): شرایط ۴گانه، الگوریتم بانکدار و تست','deep',75,1],
  ['w02_dm_2',12,'ریاضیات گسسته','مجموعه‌ها، رابطه‌ها، هم‌ارزی و ترتیب جزئی (پوست)','deep',60,2],
  ['w02_fc_dm1',12,'ریاضیات گسسته','فلش‌کارت مترو: فرمول تعداد روابط، هم‌ارزی و Poset گسسته','metro',20,2,fcTarget('ریاضیات گسسته')],
  ['w02_rev_2',13,'سیستم‌عامل','جمع‌بندی و تست زمان‌دار فرآیند، زمان‌بندی و بن‌بست','exam',60,1],

  // --- WEEK 3 (days 14..20): DS&A Start + OS Memory + Logic ---
  ['w03_ds_1',14,'ساختمان داده و طراحی الگوریتم','تحلیل پیچیدگی زمانی، نمادهای مجانبی و قضیه اصلی','deep',90,1],
  ['w03_eng_4',14,'زبان انگلیسی','۵۰۴ درس ۴ و مرور لغات هفته قبل در مترو','metro',20,3],
  ['w03_os_6',15,'سیستم‌عامل','مدیریت حافظه: صفحه‌بندی (Paging)، TLB و قطعه‌بندی','deep',75,1],
  ['w03_ld_1',16,'مدار منطقی','سیستم‌های عددی، جبر بول و جدول کارنو (K-Map)','deep',75],
  ['w03_ds_2',17,'ساختمان داده و طراحی الگوریتم','آرایه‌های خاص، پشته (Stack)، صف (Queue) و عبارات پیشوندی/پسوندی','deep',75,1],
  ['w03_fc_4',17,'ساختمان داده و طراحی الگوریتم','فلش‌کارت مترو: قضیه اصلی، رشد توابع، پشته و صف','metro',20,1,fcTarget('ساختمان داده و طراحی الگوریتم')],
  ['w03_os_7',18,'سیستم‌عامل','حافظهٔ مجازی: Page Fault، الگوریتم‌های LRU/FIFO/Optimal و Thrashing','deep',90,1],
  ['w03_ld_2',19,'مدار منطقی','مدارهای ترکیبی: مالتی‌پلکسر (MUX)، دیکدر و جمع‌کننده','deep',75],
  ['w03_fc_ld1',19,'مدار منطقی','فلش‌کارت مترو: مکمل ۲، کارنو، گیت جهانی و MUX/دیکدر','metro',20,undefined,fcTarget('مدار منطقی')],
  ['w03_rev_3',20,'ساختمان داده و طراحی الگوریتم','تست‌زنی هفتگی ساختمان داده و حافظه سیستم‌عامل','exam',60,1],

  // --- WEEK 4 (days 21..27): DS Trees + OS Disk + Logic Seq ---
  ['w04_ds_3',21,'ساختمان داده و طراحی الگوریتم','لیست‌های پیوندی و پیاده‌سازی پیچیدگی عملیات آن‌ها','deep',60,1],
  ['w04_eng_5',21,'زبان انگلیسی','۵۰۴ درس ۵ + تمرین یک متن درک مطلب','metro',20,3],
  ['w04_os_8',22,'سیستم‌عامل','فایل‌سیستم (Inode/FAT) و زمان‌بندی دیسک (SCAN/SSTF) + تست','deep',75,1],
  ['w04_fc_os2',22,'سیستم‌عامل','فلش‌کارت مترو: کل سیستم‌عامل (صفحه‌بندی، بلادی، Inode و دیسک)','metro',25,1,fcTarget('سیستم‌عامل')],
  ['w04_ds_4',23,'ساختمان داده و طراحی الگوریتم','درخت‌های دودویی، پیمایش‌ها (Pre/In/Post) و ساخت درخت','deep',90,1],
  ['w04_ld_3',24,'مدار منطقی','فلیپ‌فلاپ‌ها (JK/D/T)، جدول مشخصه و تحریک','deep',75],
  ['w04_ds_5',25,'ساختمان داده و طراحی الگوریتم','درخت جستجوی دودویی (BST)، AVL و درخت هیپ (Heap)','deep',90,1],
  ['w04_dm_3',26,'ریاضیات گسسته','ترکیبیات، اصل لانهٔ کبوتری و اصل شمول و عدم شمول','deep',60,2],
  ['w04_rev_4',27,'سیستم‌عامل','جمع‌بندی کامل سیستم‌عامل: حل سوالات ۲ سال اخیر ارشد','exam',75,1],

  // --- WEEK 5 (days 28..34): DS Graphs/Hashing + Logic Finish + Discrete ---
  ['w05_ds_6',28,'ساختمان داده و طراحی الگوریتم','درهم‌سازی (Hashing)، روش‌های رفع برخورد و درخت‌های B/B+','deep',75,1],
  ['w05_eng_6',28,'زبان انگلیسی','۵۰۴ درس ۶ و مرور سریع در مترو','metro',20,3],
  ['w05_ld_4',29,'مدار منطقی','مدارهای ترتیبی سنکرون، ماشین‌های مور/میلی و شمارنده‌ها','deep',75],
  ['w05_ds_7',30,'ساختمان داده و طراحی الگوریتم','نمایش گراف، پیمایش BFS/DFS، ترتیب توپولوژیک و مؤلفه همبندی','deep',90,1],
  ['w05_dm_4',31,'ریاضیات گسسته','روابط بازگشتی و توابع مولد (همپوشان با الگوریتم)','deep',60,2],
  ['w05_ld_5',32,'مدار منطقی','ثبات‌ها، حافظه‌ها و مبانی وریلاگ + تست کنکوری مدار منطقی','deep',75],
  ['w05_fc_ld2',32,'مدار منطقی','فلش‌کارت مترو: فلیپ‌فلاپ‌ها، مور/میلی، شمارنده و نکات وریلاگ','metro',20,undefined,fcTarget('مدار منطقی')],
  ['w05_dm_5',33,'ریاضیات گسسته','نظریه گراف، گراف اویلری/همیلتونی و رنگ‌آمیزی + تست','deep',60,2],
  ['w05_fc_dm2',33,'ریاضیات گسسته','فلش‌کارت مترو: ترکیبیات، پریش، کاتالان، اویلری و گراف مسطح','metro',20,2,fcTarget('ریاضیات گسسته')],
  ['w05_rev_5',34,'ساختمان داده و طراحی الگوریتم','آزمون جمع‌بندی فاز ۱ (C++، سیستم‌عامل، ساختمان داده، مدار)','exam',90,1,'#exam'],

  // --- WEEK 6 (days 35..41): Algorithms + Computer Architecture ---
  ['w06_alg_1',35,'ساختمان داده و طراحی الگوریتم','روش تقسیم و حل (MergeSort، QuickSort، استراسن و انتخاب)','deep',90,1],
  ['w06_eng_7',35,'زبان انگلیسی','۵۰۴ درس ۷ و مرور مترویی','metro',20,3],
  ['w06_ca_1',36,'معماری کامپیوتر','نمایش اعداد ممیز شناور IEEE-754، جمع و ضرب بوث (Booth)','deep',75],
  ['w06_alg_2',37,'ساختمان داده و طراحی الگوریتم','روش حریصانه: هافمن، کروسکال، پریم و دایکسترا + تست','deep',90,1],
  ['w06_ca_2',38,'معماری کامپیوتر','معماری پایه مانو، مدهای آدرس‌دهی و چرخه دستورالعمل','deep',75],
  ['w06_alg_3',39,'ساختمان داده و طراحی الگوریتم','برنامه‌نویسی پویا (DP): ضرب ماتریس، کوله‌پشتی، LCS و فلوید','deep',90,1],
  ['w06_fc_5',40,'ساختمان داده و طراحی الگوریتم','فلش‌کارت مترو: کل نکات ساختمان داده، مرتب‌سازی، DP و NP-Complete','metro',25,1,fcTarget('ساختمان داده و طراحی الگوریتم')],
  ['w06_rev_6',41,'ساختمان داده و طراحی الگوریتم','تست زمان‌دار الگوریتم و معماری هفته ۶','exam',60,1],

  // --- WEEK 7 (days 42..48): Alg Finish + CA Pipeline/Cache + DB Start ---
  ['w07_ca_3',42,'معماری کامپیوتر','خط‌لوله (Pipeline)، مخاطرات داده/کنترل و Forward/Stall','deep',90],
  ['w07_eng_8',42,'زبان انگلیسی','۵۰۴ درس ۸ در مترو','metro',20,3],
  ['w07_alg_4',43,'ساختمان داده و طراحی الگوریتم','مرتب‌سازی‌های خطی، عقب‌گرد، شاخه و کران و مفاهیم P/NP','deep',75,1],
  ['w07_db_1',44,'پایگاه داده','مدل ER/EER و قوانین تبدیل به جداول رابطه‌ای','deep',75,1],
  ['w07_ca_4',45,'معماری کامپیوتر','حافظه نهان (Cache): نگاشت مستقیم/انجمنی، نرخ برخورد و AMAT','deep',90],
  ['w07_db_2',46,'پایگاه داده','جبر رابطه‌ای و حساب رابطه‌ای + تمرین کوئری‌های پرتکرار','deep',75,1],
  ['w07_ca_5',47,'معماری کامپیوتر','حافظه مجازی، DMA، وقفه‌ها و مقایسه RISC/CISC + تست','deep',75],
  ['w07_fc_ca',47,'معماری کامپیوتر','فلش‌کارت مترو: IEEE-754، خط‌لوله، کش، AMAT و DMA معماری','metro',25,undefined,fcTarget('معماری کامپیوتر')],
  ['w07_rev_7',48,'معماری کامپیوتر','تست جامع معماری کامپیوتر + الگوریتم','exam',75,1],

  // --- WEEK 8 (days 49..55): DB Core + Probability Start ---
  ['w08_db_3',49,'پایگاه داده','زبان SQL: Join، Group By، زیرپرس‌وجو و Viewها','deep',75,1],
  ['w08_eng_9',49,'زبان انگلیسی','فلش‌کارت مترو: کلمات دام‌دار و ریشه‌شناسی زبان ارشد','metro',20,3,fcTarget('زبان انگلیسی')],
  ['w08_db_4',50,'پایگاه داده','وابستگی تابعی، کلید کاندید و نرمال‌سازی 1NF تا BCNF (فوق‌پرتست)','deep',90,1],
  ['w08_stat_1',51,'آمار و احتمال مهندسی','احتمال پایه، احتمال شرطی، استقلال و قضیه بیز (Bayes)','deep',60,2],
  ['w08_db_5',52,'پایگاه داده','تراکنش‌ها، ویژگی‌های ACID، سریال‌پذیری و قفل‌گذاری 2PL','deep',90,1],
  ['w08_stat_2',53,'آمار و احتمال مهندسی','متغیر تصادفی گسسته: دو‌جمله‌ای، پواسون، هندسی + تست','deep',60,2],
  ['w08_db_6',54,'پایگاه داده','بازیابی از خرابی (Log/Checkpoint)، ایندکس و درخت B+','deep',75,1],
  ['w08_fc_db',54,'پایگاه داده','فلش‌کارت مترو: جبر رابطه‌ای، SQL/NULL، نرمال‌سازی و 2PL پایگاه داده','metro',25,1,fcTarget('پایگاه داده')],
  ['w08_rev_8',55,'پایگاه داده','آزمون جامع پایگاه داده (تست‌های کنکور ۵ سال اخیر)','exam',75,1],

  // --- WEEK 9 (days 56..62): Networks Core + Probability Finish ---
  ['w09_net_1',56,'شبکه‌های کامپیوتری','مدل OSI/TCP-IP، تأخیر انتقال/انتشار و مبانی لایه فیزیکی','deep',75,1],
  ['w09_eng_10',56,'زبان انگلیسی','۵۰۴ درس ۱۰ و درک مطلب مترویی','metro',20,3],
  ['w09_net_2',57,'شبکه‌های کامپیوتری','لایه پیوند داده: CRC، پروتکل‌های ARQ (GBN/SR) و CSMA/CD','deep',90,1],
  ['w09_stat_3',58,'آمار و احتمال مهندسی','متغیر تصادفی پیوسته: یکنواخت، نمایی و نرمال + جدول Z','deep',60,2],
  ['w09_net_3',59,'شبکه‌های کامپیوتری','لایه شبکه: IPv4، زیرشبکه‌بندی (Subnetting/CIDR) و NAT (پرتست)','deep',90,1],
  ['w09_stat_4',60,'آمار و احتمال مهندسی','امید ریاضی، واریانس، توزیع توأم و قضیه حد مرکزی + تست','deep',60,2],
  ['w09_fc_stat',60,'آمار و احتمال مهندسی','فلش‌کارت مترو: تمام توزیع‌ها، بی‌حافظگی، MGF و چبیشف آمار','metro',25,2,fcTarget('آمار و احتمال مهندسی')],
  ['w09_net_4',61,'شبکه‌های کامپیوتری','الگوریتم‌های مسیریابی: RIP/OSPF/BGP، ICMP و IPv6','deep',75,1],
  ['w09_rev_9',62,'شبکه‌های کامپیوتری','تمرین زمان‌دار Subnetting و پیوند داده','exam',60,1],

  // --- WEEK 10 (days 63..69): Networks Finish + Phase 2 Wrap ---
  ['w10_net_5',63,'شبکه‌های کامپیوتری','لایه انتقال: هدر TCP/UDP، کنترل جریان و کنترل ازدحام (AIMD)','deep',90,1],
  ['w10_eng_11',63,'زبان انگلیسی','۵۰۴ درس ۱۱ و مرور فلش‌کارت در مسیر','metro',20,3],
  ['w10_net_6',64,'شبکه‌های کامپیوتری','لایه کاربرد (DNS، HTTP، SMTP) و مبانی امنیت شبکه + تست','deep',75,1],
  ['w10_fc_6',65,'شبکه‌های کامپیوتری','فلش‌کارت مترو: ARQ، Subnetting، TCP Tahoe/Reno و امنیت شبکه','metro',25,1,fcTarget('شبکه‌های کامپیوتری')],
  ['w10_rev_dbnet',66,'پایگاه داده','مرور سریع نرمال‌سازی، SQL و TCP/IP از روی یادداشت‌ها','deep',60,1],
  ['w10_rev_osds',67,'ساختمان داده و طراحی الگوریتم','مرور بازیابی (Active Recall) درخت‌ها، گراف و صفحه‌بندی OS','deep',60,1],
  ['w10_rev_10',68,'شبکه‌های کامپیوتری','آزمون جمع‌بندی فاز ۲ (شبیه‌ساز کامل یک کنکور ارشد قدیمی‌تر)','exam',120,1,'#exam'],

  // --- WEEK 11 (days 70..76): AI & Sharif ML + SE Start ---
  ['w11_ai_1',70,'هوش مصنوعی','جستجوی ناآگاهانه (BFS/DFS/IDS/UCS) و آگاهانه (A* و هیوریستیک مجاز)','deep',90,1],
  ['w11_eng_12',70,'زبان انگلیسی','۵۰۴ درس ۱۲ در مترو','metro',20,3],
  ['w11_se_1',71,'مهندسی نرم‌افزار','فرآیند تولید نرم‌افزار (Waterfall، Spiral، Agile و Scrum — اسلاید شریف)','deep',75],
  ['w11_ai_2',72,'هوش مصنوعی','جستجوی محلی، CSP (پس‌گرد و Forward Checking) و بازی‌های Minimax/Alpha-Beta','deep',90,1],
  ['w11_se_2',73,'مهندسی نرم‌افزار','مهندسی نیازمندی‌ها، مدل‌سازی UML (Use Case، Class، Sequence)','deep',75],
  ['w11_ai_3',74,'هوش مصنوعی','منطق گزاره‌ای و مرتبه اول، استنتاج و شبکه‌های بیزین','deep',75,1],
  ['w11_se_3',75,'مهندسی نرم‌افزار','طراحی معماری نرم‌افزار، پیمانه‌ای بودن (Cohesion/Coupling) و الگوهای طراحی','deep',75],
  ['w11_rev_11',76,'هوش مصنوعی','تست زمان‌دار جستجو، بازی‌ها و شبکه‌های بیزین','exam',60,1],

  // --- WEEK 12 (days 77..83): ML (Sharif) + SE Finish + Theory Start ---
  ['w12_ml_1',77,'هوش مصنوعی','یادگیری ماشین (شریف): رگرسیون خطی/لجستیک، Bias-Variance و Regularization','deep',90,1],
  ['w12_eng_13',77,'زبان انگلیسی','تست درک مطلب تخصصی کنکور سال‌های اخیر در مترو','metro',25,3],
  ['w12_se_4',78,'مهندسی نرم‌افزار','آزمون نرم‌افزار (White-Box، Black-Box، پیچیدگی سیکلوماتیک McCabe) + تست','deep',75],
  ['w12_ml_2',79,'هوش مصنوعی','یادگیری ماشین (شریف): درخت تصمیم، آنتروپی/IG، SVM و KNN','deep',90,1],
  ['w12_fl_1',80,'نظریه زبان‌ها و ماشین‌ها','زبان‌های منظم، DFA/NFA و تبدیل NFA به DFA + کمینه‌سازی','deep',75],
  ['w12_ml_3',81,'هوش مصنوعی','یادگیری ماشین (شریف): شبکه‌های عصبی، خوشه‌بندی K-Means و ارزیابی (Precision/Recall/ROC)','deep',90,1],
  ['w12_fc_ai',81,'هوش مصنوعی','فلش‌کارت مترو: A*، بیزین، L1/L2، SVM، درخت تصمیم و معیارهای ML','metro',25,1,fcTarget('هوش مصنوعی')],
  ['w12_se_5',82,'مهندسی نرم‌افزار','مدیریت پروژه، تخمین هزینه (COCOMO)، نگهداری و تست جامع SE','deep',60],
  ['w12_fc_se',82,'مهندسی نرم‌افزار','فلش‌کارت مترو: UML، چسبندگی/وابستگی، الگوها، McCabe و COCOMO','metro',20,undefined,fcTarget('مهندسی نرم‌افزار')],
  ['w12_rev_12',83,'هوش مصنوعی','تست جامع هوش مصنوعی و یادگیری ماشین ارشد','exam',75,1],

  // --- WEEK 13 (days 84..90): Theory of Languages + Management (IT) ---
  ['w13_fl_2',84,'نظریه زبان‌ها و ماشین‌ها','عبارات منظم، لم تزریق زبان‌های منظم و خواص بستاری','deep',75],
  ['w13_mgmt_1',84,'اصول و مبانی مدیریت','فصل ۱ و ۲ مدیریت (ویژه IT): مفاهیم پایه، مکاتب کلاسیک و نئوکلاسیک','metro',45],
  ['w13_fl_3',85,'نظریه زبان‌ها و ماشین‌ها','گرامرهای مستقل از متن (CFG)، فرم چامسکی و ماشین پشته (PDA)','deep',75],
  ['w13_mgmt_2',86,'اصول و مبانی مدیریت','برنامه‌ریزی، تصمیم‌گیری، مدیریت بر مبنای هدف (MBO) و سازماندهی','metro',45],
  ['w13_fl_4',87,'نظریه زبان‌ها و ماشین‌ها','ماشین تورینگ، سلسله‌مراتب چامسکی و تصمیم‌پذیری + تست کنکوری','deep',75],
  ['w13_fc_fl',87,'نظریه زبان‌ها و ماشین‌ها','فلش‌کارت مترو: چامسکی، بستاری CFL، CYK، تورینگ و قضیه رایس','metro',20,undefined,fcTarget('نظریه زبان‌ها و ماشین‌ها')],
  ['w13_mgmt_3',88,'اصول و مبانی مدیریت','تئوری‌های انگیزش (مازلو/هرزبرگ/مک‌کللند)، رهبری و کنترل + تست IT','deep',60],
  ['w13_fc_mgmt',88,'اصول و مبانی مدیریت','فلش‌کارت مترو: مکاتب، انگیزش هرزبرگ/وروم، سبک رهبری و کنترل مدیریت','metro',20,undefined,fcTarget('اصول و مبانی مدیریت')],
  ['w13_calc_1',89,'ریاضی عمومی','ریاضی ۲ (حل‌شده): توابع چندمتغیره، مشتق جزئی و گرادیان (کم‌ضرر در کمبود وقت)','deep',60,3],
  ['w13_rev_13',90,'نظریه زبان‌ها و ماشین‌ها','تست زمان‌دار نظریه زبان‌ها و اصول مدیریت','exam',60,2],

  // --- WEEK 14 (days 91..97): Calc 2 + Linear Algebra (P3) + Core Refresh ---
  ['w14_calc_2',91,'ریاضی عمومی','ریاضی ۲ (حل‌شده): انتگرال دوگانه/سه‌گانه و تغییر متغیر قطبی','deep',60,3],
  ['w14_eng_14',91,'زبان انگلیسی','مرور واژگان پرتکرار کنکور ۱۴۰۱ تا ۱۴۰۵ در مترو','metro',20,3],
  ['w14_la_1',92,'جبر خطی','ماتریس‌ها، دترمینان، دستگاه معادلات خطی و رتبهٔ ماتریس','deep',60,3],
  ['w14_calc_3',93,'ریاضی عمومی','سری‌های عددی و توانی، آزمون‌های همگرایی و بسط تیلور','deep',60,3],
  ['w14_fc_calc',93,'ریاضی عمومی','فلش‌کارت مترو: گرادیان، هسین، ژاکوبین، گرین و سری‌های مک‌لورن','metro',20,3,fcTarget('ریاضی عمومی')],
  ['w14_la_2',94,'جبر خطی','فضای برداری، استقلال خطی، مقادیر و بردارهای ویژه (پرتکرارترین مبحث جبر)','deep',60,3],
  ['w14_fc_la',94,'جبر خطی','فلش‌کارت مترو: رتبه-پوچی، دترمینان، مقادیر ویژه، قطری‌سازی و SVD','metro',20,3,fcTarget('جبر خطی')],
  ['w14_fc_7',95,'سیستم‌عامل','فلش‌کارت مترو: مرور جامع کارت‌های سررسیدشدهٔ کل ۱۶ درس','metro',30,1,'#flashcards'],
  ['w14_rev_14',96,'ساختمان داده و طراحی الگوریتم','آزمون جامع پایان فاز ۳ (شبیه‌ساز کامل کامپیوتر یا IT)','exam',150,1,'#exam'],

  // --- WEEK 15 (days 98..104): Phase 4 High-Impact Review & Error Log ---
  ['w15_rev_cpp',98,'مبانی برنامه‌سازی','جمع‌بندی سریع C++ + مرور غلط‌های پرتکرار','deep',60,1],
  ['w15_rev_ds',99,'ساختمان داده و طراحی الگوریتم','جمع‌بندی سریع درخت، گراف، پیچیدگی و DP + ۲۰ تست منتخب','deep',90,1],
  ['w15_rev_os',100,'سیستم‌عامل','جمع‌بندی سریع زمان‌بندی، همگام‌سازی و حافظه مجازی','deep',75,1],
  ['w15_rev_hw',101,'معماری کامپیوتر','جمع‌بندی مدار منطقی + پایپ‌لاین و کش معماری','deep',75],
  ['w15_fc_hw',101,'معماری کامپیوتر','فلش‌کارت مترو: مرور سریع مدار منطقی و معماری کامپیوتر','metro',25,undefined,fcTarget('معماری کامپیوتر')],
  ['w15_rev_db',102,'پایگاه داده','جمع‌بندی نرمال‌سازی، SQL و تراکنش‌های پایگاه داده','deep',75,1],
  ['w15_rev_net',103,'شبکه‌های کامپیوتری','جمع‌بندی Subnetting، کنترل ازدحام TCP و پیوند داده','deep',75,1],
  ['w15_fc_dbnet',103,'شبکه‌های کامپیوتری','فلش‌کارت مترو: مرور سریع فرمول‌های شبکه و پایگاه داده','metro',25,1,fcTarget('شبکه‌های کامپیوتری')],
  ['w15_mock_1',104,'ساختمان داده و طراحی الگوریتم','شبیه‌ساز دفترچهٔ کامل کنکور ۱۴۰۱ + تحلیل کارنامه','exam',180,1,'#exam'],

  // --- WEEK 16 (days 105..111): Phase 4 Review Part 2 ---
  ['w16_rev_ai',105,'هوش مصنوعی','جمع‌بندی جستجو، بیزین و الگوریتم‌های ML شریف','deep',75,1],
  ['w16_rev_se',106,'مهندسی نرم‌افزار','جمع‌بندی فرآیندها، UML، تست و نکات مدیریت IT','deep',75],
  ['w16_rev_fl',107,'نظریه زبان‌ها و ماشین‌ها','جمع‌بندی DFA/CFG/تورینگ و نکات لم تزریق','deep',60],
  ['w16_rev_math',108,'ریاضیات گسسته','جمع‌بندی گسسته و آمار و احتمال (تیپ‌های حتمی کنکور)','deep',75,2],
  ['w16_fc_8',109,'مبانی برنامه‌سازی','فلش‌کارت مترو: مرور تمام کارت‌های سررسیدشده و دشوار کل دروس','metro',30,1,'#flashcards'],
  ['w16_fc_eng',109,'زبان انگلیسی','فلش‌کارت مترو: مرور واژگان ۵۰۴ و ترفندهای کلوزتست','metro',20,3,fcTarget('زبان انگلیسی')],
  ['w16_rev_mgmt',110,'اصول و مبانی مدیریت','جمع‌بندی سریع مکاتب و تست‌های مدیریت ویژه IT','metro',45],
  ['w16_mock_2',111,'سیستم‌عامل','شبیه‌ساز دفترچهٔ کامل کنکور ۱۴۰۲ + تحلیل کامل پاسخ‌برگ','exam',180,1,'#exam'],

  // --- WEEK 17-19 (days 112..130): Phase 5 Full Konkoor Simulation Sprint ---
  ['w17_mock_1403',112,'شبکه‌های کامپیوتری','آزمون شبیه‌ساز کامل کنکور ۱۴۰۳ (در شرایط واقعی و بدون وقفه)','exam',180,1,'#exam'],
  ['w17_an_1403',113,'شبکه‌های کامپیوتری','تحلیل خط‌به‌خط دفترچه ۱۴۰۳ و ثبت غلط‌ها در یادداشت‌ها','deep',90,1],
  ['w17_fc_all1',114,'ساختمان داده و طراحی الگوریتم','فلش‌کارت مترو: مرور ضربتی کارت‌های سررسیدشدهٔ SM-2','metro',25,1,'#flashcards'],
  ['w17_fix_1',115,'پایگاه داده','رفع اشکال ۲ درس ضعیف‌تر بر اساس کارنامهٔ ۱۴۰۳','deep',90,1],
  ['w17_mock_1403it',117,'مهندسی نرم‌افزار','شبیه‌ساز دفترچهٔ کامل کنکور IT ۱۴۰۳ + تحلیل نقاط مشترک','exam',180,1,'#exam'],
  ['w18_mock_1404',119,'ساختمان داده و طراحی الگوریتم','آزمون شبیه‌ساز کامل کنکور ۱۴۰۴ (کامپیوتر ۱۲۷۷)','exam',180,1,'#exam'],
  ['w18_an_1404',120,'ساختمان داده و طراحی الگوریتم','تحلیل کامل کنکور ۱۴۰۴ + مرور خلاصه‌نکات ضریب ۴','deep',90,1],
  ['w18_fc_all2',121,'هوش مصنوعی','فلش‌کارت مترو: مرور ضربتی هوش مصنوعی، ML و نرم‌افزار','metro',25,1,fcTarget('هوش مصنوعی')],
  ['w18_mock_1404it',122,'اصول و مبانی مدیریت','شبیه‌ساز دفترچهٔ کامل کنکور IT ۱۴۰۴ + تحلیل','exam',150,2,'#exam'],
  ['w18_fix_2',124,'هوش مصنوعی','بستن اشکالات پرتکرار هوش، شبکه و سیستم‌عامل','deep',90,1],
  ['w19_mock_1405',126,'سیستم‌عامل','آزمون شبیه‌ساز کامل کنکور ۱۴۰۵ (آخرین دوره — معیار نهایی)','exam',180,1,'#exam'],
  ['w19_an_1405',127,'سیستم‌عامل','تحلیل نهایی کنکور ۱۴۰۵ و مرور برگه‌های خلاصه','deep',90,1],
  ['w19_final_fc',129,'مبانی برنامه‌سازی','تورق سریع کل فلش‌کارت‌های کنکور، فرمول‌ها و آرامش قبل از آزمون','metro',45,1,'#flashcards'],
  ['w19_ready',130,'ساختمان داده و طراحی الگوریتم','آماده‌سازی مدارک، مرور سبک نیم‌ساعته و خواب کافی برای کنکور ۱۴۰۶ 🎯','metro',30,1]
]

function todayIso(){
  const d=new Date()
  const y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,'0'), day=String(d.getDate()).padStart(2,'0')
  return `${y}-${m}-${day}`
}

function isoToLocalMidnight(iso){
  const [y,m,d]=(iso||todayIso()).split('-').map(Number)
  return new Date(y,(m||1)-1,d||1).getTime()
}

function addDaysIso(iso, delta){
  const d=new Date(isoToLocalMidnight(iso)+delta*DAY_MS)
  const y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,'0'), day=String(d.getDate()).padStart(2,'0')
  return `${y}-${m}-${day}`
}

function ensurePlanner(){
  if(!state.planner||typeof state.planner!=='object'){
    state.planner={
      track:'both',
      startDate:todayIso(),
      dailyHours:4,
      done:{},
      skipped:{},
      custom:[],
      updated:Date.now()
    }
  }
  const p=state.planner
  if(!['both','ce','it'].includes(p.track))p.track='both'
  if(!/^\d{4}-\d{2}-\d{2}$/.test(p.startDate||''))p.startDate=todayIso()
  if(!Number.isFinite(p.dailyHours)||p.dailyHours<0.5||p.dailyHours>12)p.dailyHours=4
  p.done=p.done&&typeof p.done==='object'?p.done:{}
  p.skipped=p.skipped&&typeof p.skipped==='object'?p.skipped:{}
  p.custom=Array.isArray(p.custom)?p.custom:[]
  return p
}

export function subjectPriority(subject, track='both'){
  return SUBJECT_META[subject]?.[track]??2
}

function buildTasks(p){
  const track=p.track
  const built=RAW_MISSIONS.map(([id,day,subject,title,slot,minutes,explicitPrio,target])=>{
    const subPrio=subjectPriority(subject,track)
    // Dynamic priority adapts automatically to selected track (e.g., Logic/CA become P3 in IT; SE/Mgmt become P1 in IT)
    const priority=explicitPrio && subPrio===explicitPrio ? explicitPrio : (explicitPrio===3 ? 3 : subPrio)
    return {
      id,
      day,
      week:Math.floor(day/7)+1,
      subject,
      title,
      slot,
      minutes,
      priority,
      target:target||`#library/${encodeURIComponent(subject)}`,
      custom:false
    }
  })
  const customs=(p.custom||[]).filter(t=>!t.deleted).map(t=>({
    id:t.id,
    day:t.dueDay,
    week:Math.floor(t.dueDay/7)+1,
    subject:t.subject,
    title:t.title,
    slot:t.slot,
    minutes:t.minutes,
    priority:t.priority,
    target:`#library/${encodeURIComponent(t.subject)}`,
    custom:true
  }))
  return [...built,...customs]
}

function dayIndex(p){
  const diff=Math.floor((isoToLocalMidnight(todayIso())-isoToLocalMidnight(p.startDate))/DAY_MS)
  return Math.max(0,diff)
}

function daysToKonkoor(){
  return Math.max(0,Math.ceil((isoToLocalMidnight(KONKOOR_ISO)-isoToLocalMidnight(todayIso()))/DAY_MS))
}

function computeStreak(doneMap){
  const days=new Set()
  for(const ts of Object.values(doneMap||{})){
    if(!Number.isFinite(ts)||ts<=0)continue
    const d=new Date(ts)
    days.add(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`)
  }
  if(!days.size)return 0
  let streak=0
  let cursor=todayIso()
  if(!days.has(cursor))cursor=addDaysIso(cursor,-1)
  while(days.has(cursor)){
    streak++
    cursor=addDaysIso(cursor,-1)
  }
  return streak
}

function sortMissions(list){
  const slotRank={metro:0,deep:1,exam:2}
  return [...list].sort((a,b)=>a.priority-b.priority||(a.day-b.day)||(slotRank[a.slot]-slotRank[b.slot]))
}

function analyze(p){
  const tasks=buildTasks(p)
  const today=dayIndex(p)
  const done=p.done||{}, skipped=p.skipped||{}
  const isDone=t=>!!done[t.id]
  const isSkipped=t=>!!skipped[t.id]&&!done[t.id]

  // Active today tasks + if today has no scheduled task (e.g. light day or beyond day 130), pull next upcoming active tasks into a "پیشنهاد بعدی" bucket
  const todayTasks=sortMissions(tasks.filter(t=>t.day===today&&!isSkipped(t)))
  const overdue=sortMissions(tasks.filter(t=>t.day<today&&!isDone(t)&&!isSkipped(t)))
  const upcoming=sortMissions(tasks.filter(t=>t.day>today&&!isDone(t)&&!isSkipped(t)))

  const todayDone=todayTasks.filter(isDone).length
  const todayTotal=todayTasks.length
  const todayP1=todayTasks.filter(t=>t.priority===1)
  const todayP1Done=todayP1.filter(isDone).length
  const overdueP1=overdue.filter(t=>t.priority===1)
  const overdueP2=overdue.filter(t=>t.priority===2)
  const overdueP3=overdue.filter(t=>t.priority===3)

  const activeTasks=tasks.filter(t=>!isSkipped(t))
  const totalDone=activeTasks.filter(isDone).length
  const overallPct=activeTasks.length?Math.round(100*totalDone/activeTasks.length):0
  const streak=computeStreak(done)

  // Dynamic Konkoor Coach Message
  let coach={tone:'steady',badge:'برنامهٔ امروز آماده است',title:'',body:'',action:null}
  if(overdueP1.length>0){
    coach={
      tone:'warn',
      badge:`هشدار دوستانه · ${fa(overdueP1.length)} حیاتی عقب‌افتاده`,
      title:'نگران نباش؛ اول ستون‌های ضریب ۴ رو نجات بده!',
      body:`الان ${fa(overdueP1.length)} ماموریت حیاتی (P1) عقب افتاده${overdueP3.length?` و ${fa(overdueP3.length)} مورد کم‌ضرر (P3) هم تو صف مونده`:''}. برای اینکه استرس نگیری و کمترین آسیب به رتبه‌ت بخوره، ${overdueP3.length?'تسک‌های P3 رو حذف کن و ':''}امروز فقط P1ها رو ببند.`,
      action:overdueP3.length?'rescue':'realign'
    }
  }else if(todayTotal>0&&todayDone===todayTotal){
    coach={
      tone:'great',
      badge:streak>1?`روند ${fa(streak)} روزه فعال`:'تارگت امروز تکمیل شد',
      title:'دمت گرم! تمام ماموریت‌های امروزت ۱۰۰٪ بسته شد 🏆',
      body:'کار امروزت تمومه و ذهن‌ت نیاز به تثبیت داره. اگر انرژی اضافه داری می‌تونی چند تا فلش‌کارت مرور کنی یا از ماموریت‌های فردا جلو بزنی.',
      action:null
    }
  }else if(todayP1.length>0&&todayP1Done===todayP1.length&&todayDone<todayTotal){
    coach={
      tone:'great',
      badge:'ایمنی کنکور امروز: ۱۰۰٪',
      title:'عالیه! همهٔ ستون‌های ضریب ۴ امروزت بسته شد 🛡️',
      body:'مهم‌ترین بخش امروز که روی رتبهٔ کنکور اثر مستقیم داره انجام شده. بقیهٔ تسک‌ها رتبه‌ساز یا تکمیلی هستن؛ اگر وقت داشتی بزن، وگرنه خیالت راحت باشه!',
      action:null
    }
  }else if(todayDone>0){
    const remP1=todayP1.length-todayP1Done
    coach={
      tone:'steady',
      badge:`${fa(todayDone)} از ${fa(todayTotal)} انجام شد`,
      title:'استارت عالی! موتور امروزت روشن شده 🔥',
      body:remP1>0
        ?`فقط ${fa(remP1)} ماموریت حیاتی (P1) دیگه مونده تا سقف ایمنی کنکور امروزت بسته بشه. با تمرکز همین رو تموم کن!`
        :`فقط ${fa(todayTotal-todayDone)} ماموریت دیگه مونده تا امروز ۱۰۰٪ تیک بخوره.`,
      action:null
    }
  }else if(overdueP2.length+overdueP3.length>0){
    coach={
      tone:'steady',
      badge:'بدون عقب‌افتادگی حیاتی',
      title:'خیالت راحت؛ هیچ درس ضریب ۴ی عقب نیفتاده 👌',
      body:`فقط ${fa(overdueP2.length+overdueP3.length)} تسک رتبه‌ساز یا کم‌ضرر از روزهای قبل مونده. اول ماموریت‌های P1 امروزت رو بزن، بعد اگر وقت شد سراغ اون‌ها برو یا P3ها رو رد کن.`,
      action:overdueP3.length?'rescue':null
    }
  }else{
    coach={
      tone:'steady',
      badge:`روز ${fa(today+1)} از برنامه`,
      title:'نقشهٔ امروزت شفافه؛ از اولین تیک شروع کن 🎯',
      body:todayTasks.length
        ?`امروز ${fa(todayTasks.length)} ماموریت داری (${fa(todayP1.length)} حیاتی ضریب ۴). کارهای «مترو» رو تو مسیر بزن و کارهای «عمیق» رو با تمرکز و قلم‌به‌دست.`
        :'امروز روز استراحت / بافر جبرانیه! می‌تونی عقب‌افتاده‌ها رو ببندی، فلش‌کارت مرور کنی یا از فردا جلو بزنی.',
      action:null
    }
  }

  // Next urgent mission for Home dashboard & quick-start
  const nextMission=overdueP1[0]||todayTasks.find(t=>!isDone(t))||overdue[0]||upcoming[0]||null

  return {
    tasks,today,todayTasks,overdue,upcoming,
    todayDone,todayTotal,todayP1,todayP1Done,
    overdueP1,overdueP2,overdueP3,
    totalDone,totalActive:activeTasks.length,overallPct,streak,
    coach,nextMission
  }
}

export function plannerSummary(){
  const p=ensurePlanner()
  const a=analyze(p)
  return {
    track:p.track,
    todayDone:a.todayDone,
    todayTotal:a.todayTotal,
    overdueP1:a.overdueP1.length,
    overdueTotal:a.overdue.length,
    streak:a.streak,
    overallPct:a.overallPct,
    coach:a.coach,
    nextMission:a.nextMission
  }
}

const PRIO_LABEL={
  1:['P1 حیاتی','ضریب ۴ · اولویت اول','p1'],
  2:['P2 مهم','رتبه‌ساز','p2'],
  3:['P3 کم‌ضرر','قابل تعویق در کمبود وقت','p3']
}

const SLOT_LABEL={
  metro:['مسیر / مترو','train'],
  deep:['مطالعه عمیق','book-open-text'],
  exam:['آزمون و تست','clipboard-list']
}

function feedbackForToggle(task, checked, after){
  if(!checked)return 'تیک ماموریت برداشته شد.'
  if(after.todayTotal>0&&after.todayDone===after.todayTotal){
    return `🏆 شاهکار! ۱۰۰٪ ماموریت‌های امروز تکمیل شد${after.streak>1?` (روند ${fa(after.streak)} روزه!)`:'!'}`
  }
  if(task.priority===1){
    if(after.todayP1.length>0&&after.todayP1Done===after.todayP1.length){
      return '🛡️ آفرین! همهٔ ستون‌های ضریب ۴ امروز بسته شد — ایمنی کنکور امروز ۱۰۰٪!'
    }
    return '🔥 دمت گرم! یک ماموریت حیاتی ضریب ۴ تیک خورد.'
  }
  if(task.priority===2)return '✨ عالی! یک درس رتبه‌ساز تو رو یه پله جلو انداخت.'
  return '👍 کارت درسته! امتیاز اضافهٔ تکمیلی گرفتی.'
}

let activeView='today'

export function renderPlanner(host){
  const p=ensurePlanner()

  function toggleTask(id, taskObj){
    const wasDone=!!p.done[id]
    if(wasDone){
      delete p.done[id]
    }else{
      p.done[id]=Date.now()
      delete p.skipped[id]
    }
    p.updated=Date.now()
    save()
    const after=analyze(p)
    toast(feedbackForToggle(taskObj,!wasDone,after))
    paint()
  }

  function skipTask(id){
    p.skipped[id]=Date.now()
    delete p.done[id]
    p.updated=Date.now()
    save()
    toast('ماموریت کم‌ضرر رد شد تا روی دروس حیاتی تمرکز کنی.')
    paint()
  }

  function restoreSkipped(){
    p.skipped={}
    p.updated=Date.now()
    save()
    toast('همهٔ ماموریت‌های ردشده به برنامه برگشتند.')
    paint()
  }

  function deleteCustom(id){
    const item=p.custom.find(t=>t.id===id)
    if(item)item.deleted=true
    delete p.done[id]
    delete p.skipped[id]
    p.updated=Date.now()
    save()
    toast('تسک شخصی حذف شد.')
    paint()
  }

  function rescueMode(a){
    let n=0
    for(const t of a.overdueP3){
      p.skipped[t.id]=Date.now()
      n++
    }
    p.updated=Date.now()
    save()
    toast(n?`⚡ حالت نجات فعال شد: ${fa(n)} تسک کم‌ضرر (P3) حذف شد تا فقط روی ضریب ۴ها تمرکز کنی!`:'تسک P3 عقب‌افتاده‌ای وجود ندارد.')
    paint()
  }

  function realignFromToday(a){
    const firstUndone=a.overdueP1[0]||a.overdueP2[0]||a.overdue[0]
    if(!firstUndone){
      toast('برنامه کاملاً روی ریل است!')
      return
    }
    // Shift startDate forward so firstUndone lands cleanly on Today
    p.startDate=addDaysIso(todayIso(),-firstUndone.day)
    p.updated=Date.now()
    save()
    toast('🎯 برنامه هوشمندانه از امروز بازتنظیم شد — بدون عقب‌افتادگی ادامه بده!')
    paint()
  }

  function openAddTaskModal(todayIdx){
    const d=modal('افزودن ماموریت شخصی',`
      <form id="addTaskForm" class="auth-form">
        <label>عنوان ماموریت
          <input id="tkTitle" placeholder="مثلاً: حل ۲۰ تست صفحه‌بندی سیستم‌عامل" required maxlength="200">
        </label>
        <label>درس مرتبط
          <select id="tkSubject">${ALL_SUBJECTS.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select>
        </label>
        <div class="tm-form-row">
          <label>اولویت کنکوری
            <select id="tkPrio">
              <option value="1">P1 · حیاتی (ضریب ۴)</option>
              <option value="2">P2 · مهم (رتبه‌ساز)</option>
              <option value="3">P3 · تکمیلی (کم‌ضرر)</option>
            </select>
          </label>
          <label>بازهٔ مطالعه
            <select id="tkSlot">
              <option value="deep">مطالعه عمیق / قلم‌به‌دست</option>
              <option value="metro">مسیر / مترو (سبک)</option>
              <option value="exam">آزمون و تست زمان‌دار</option>
            </select>
          </label>
        </div>
        <div class="tm-form-row">
          <label>مدت تقریبی (دقیقه)
            <input id="tkMin" type="number" min="10" max="240" step="5" value="45" required>
          </label>
          <label>زمان انجام
            <select id="tkDue">
              <option value="${todayIdx}">امروز</option>
              <option value="${todayIdx+1}">فردا</option>
              <option value="${todayIdx+2}">پس‌فردا</option>
            </select>
          </label>
        </div>
        <button type="submit" class="btn" style="margin-top:6px">${icon('plus',17)} ثبت در تسک‌مستر</button>
      </form>
    `)
    $('#addTaskForm',d).onsubmit=e=>{
      e.preventDefault()
      const title=$('#tkTitle',d).value.trim()
      if(!title)return
      const subject=$('#tkSubject',d).value
      const priority=Number($('#tkPrio',d).value)||1
      const slot=$('#tkSlot',d).value
      const minutes=Math.min(240,Math.max(10,Number($('#tkMin',d).value)||45))
      const dueDay=Number($('#tkDue',d).value)||todayIdx
      const id='ct_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)
      p.custom.unshift({id,title,subject,priority,slot,minutes,dueDay,created:Date.now()})
      p.updated=Date.now()
      save()
      d.close()
      toast('ماموریت شخصی به صف اضافه شد ✅')
      paint()
    }
  }

  function openPlanSettings(){
    const skippedCount=Object.keys(p.skipped||{}).length
    const d=modal('تنظیمات تسک‌مستر',`
      <form id="planCfg" class="auth-form">
        <label>تاریخ شروع برنامه (میلادی)
          <input id="cfgStart" type="date" value="${esc(p.startDate)}" required>
        </label>
        <label>ساعت مطالعهٔ هدف روزانه
          <input id="cfgHours" type="number" min="1" max="12" step="0.5" value="${p.dailyHours}" required>
        </label>
        <div class="actions" style="margin-top:6px">
          <button type="submit" class="btn">${icon('check',17)} ذخیره تنظیمات</button>
          ${skippedCount?`<button type="button" class="btn light" id="restoreSkp">برگرداندن ${fa(skippedCount)} تسک ردشده</button>`:''}
        </div>
      </form>
    `)
    $('#planCfg',d).onsubmit=e=>{
      e.preventDefault()
      const sd=$('#cfgStart',d).value
      const hrs=Number($('#cfgHours',d).value)
      if(/^\d{4}-\d{2}-\d{2}$/.test(sd))p.startDate=sd
      if(Number.isFinite(hrs)&&hrs>=0.5&&hrs<=12)p.dailyHours=hrs
      p.updated=Date.now()
      save()
      d.close()
      toast('تنظیمات برنامه ذخیره شد.')
      paint()
    }
    if($('#restoreSkp',d))$('#restoreSkp',d).onclick=()=>{d.close();restoreSkipped()}
  }

  function taskCard(t, isOverdue=false){
    const checked=!!p.done[t.id]
    const [pLabel,pHint,pCls]=PRIO_LABEL[t.priority]
    const [slotTxt]=SLOT_LABEL[t.slot]||['مطالعه']
    const openLabel=t.target.startsWith('#flashcards')?'فلش‌کارت':t.target==='#exam'?'شبیه‌ساز':'منبع درس'
    return `<article class="tm-task ${pCls} ${checked?'done':''} ${isOverdue?'overdue':''}">
      <button type="button" class="tm-check" data-toggle="${esc(t.id)}" aria-pressed="${checked}" aria-label="${checked?'برداشتن تیک':'تکمیل ماموریت'}">
        ${checked?icon('check',16):''}
      </button>
      <div class="tm-task-body">
        <div class="tm-task-badges">
          <span class="tm-prio ${pCls}" title="${esc(pHint)}">${pLabel}</span>
          <span class="tm-subj">${esc(t.subject)}</span>
          <span class="tm-slot ${t.slot}">${t.slot==='metro'?'🚇 ':t.slot==='exam'?'📝 ':'📚 '}${slotTxt}</span>
          <span class="tm-min">${fa(t.minutes)} دقیقه</span>
          ${isOverdue?`<span class="tm-late">عقب‌افتاده</span>`:''}
        </div>
        <h3>${esc(t.title)}</h3>
      </div>
      <div class="tm-task-actions">
        <a class="tm-open" href="${esc(t.target)}" title="رفتن مستقیم به منبع">${openLabel} ${icon('chevron-left',15)}</a>
        ${!checked&&(t.priority===3||isOverdue)&&!t.custom?`<button type="button" class="tm-skip" data-skip="${esc(t.id)}" title="رد کردن کم‌ضرر (کمترین آسیب کنکور)">${icon('x',15)}</button>`:''}
        ${t.custom?`<button type="button" class="tm-skip" data-del="${esc(t.id)}" title="حذف تسک شخصی">${icon('trash-2',15)}</button>`:''}
      </div>
    </article>`
  }

  function paint(){
    const a=analyze(p)
    const todayPct=a.todayTotal?Math.round(100*a.todayDone/a.todayTotal):100
    const p1Pct=a.todayP1.length?Math.round(100*a.todayP1Done/a.todayP1.length):100
    const leftDays=daysToKonkoor()
    const metroToday=a.todayTasks.filter(t=>t.slot==='metro')
    const deepToday=a.todayTasks.filter(t=>t.slot!=='metro')
    const taskIndex=new Map(a.tasks.map(t=>[t.id,t]))

    let bodyHtml=''
    if(activeView==='today'){
      const upcomingPreview=a.upcoming.slice(0,3)
      bodyHtml=`
        ${a.overdue.length?`
          <section class="tm-rescue panel">
            <div class="tm-rescue-head">
              <div>
                <span class="tm-rescue-kicker">${icon('circle-alert',16)} صف عقب‌افتاده‌ها (${fa(a.overdue.length)} مورد)</span>
                <p>حیاتی (P1): <b>${fa(a.overdueP1.length)}</b> · مهم (P2): <b>${fa(a.overdueP2.length)}</b> · کم‌ضرر (P3): <b>${fa(a.overdueP3.length)}</b></p>
              </div>
              <div class="tm-rescue-btns">
                ${a.overdueP3.length?`<button type="button" class="btn outline" id="btnRescue">${icon('zap',16)} حالت نجات (حذف P3ها)</button>`:''}
                <button type="button" class="btn light" id="btnRealign">${icon('refresh-cw',16)} بازتنظیم از امروز</button>
              </div>
            </div>
            <div class="tm-list">${a.overdue.slice(0,8).map(t=>taskCard(t,true)).join('')}</div>
            ${a.overdue.length>8?`<p class="hint" style="margin-top:8px">و ${fa(a.overdue.length-8)} مورد قدیمی‌تر دیگر (با «بازتنظیم از امروز» همه مرتب روی تقویم پخش می‌شوند).</p>`:''}
          </section>
        `:''}

        <section class="tm-section">
          <div class="tm-sec-head">
            <div>
              <h2>ماموریت‌های امروز</h2>
              <span class="muted">مرتب‌شده از حیاتی‌ترین (ضریب ۴) تا کم‌ضررترین — اگر نرسیدی از پایین لیست بزن!</span>
            </div>
            <span class="tm-pill">${fa(a.todayDone)} از ${fa(a.todayTotal)} تیک خورد</span>
          </div>

          ${a.todayTasks.length?`
            ${metroToday.length?`
              <div class="tm-group-label metro">🚇 سبک · مناسب مترو و مسیر (${fa(metroToday.length)})</div>
              <div class="tm-list">${metroToday.map(t=>taskCard(t,false)).join('')}</div>
            `:''}
            ${deepToday.length?`
              <div class="tm-group-label deep">📚 مطالعهٔ عمیق و تست (قلم‌به‌دست · ${fa(deepToday.length)})</div>
              <div class="tm-list">${deepToday.map(t=>taskCard(t,false)).join('')}</div>
            `:''}
          `:`
            <div class="empty tm-rest">
              ${icon('sparkles',30)}
              <h3>امروز روز بافر و مرور آزاده!</h3>
              <p>هیچ تسک اجباری جدیدی برای امروز ثبت نشده. می‌تونی از ماموریت‌های فردا جلو بزنی، فلش‌کارت مرور کنی یا یه تسک شخصی اضافه کنی.</p>
            </div>
          `}
        </section>

        ${upcomingPreview.length?`
          <section class="tm-section">
            <div class="tm-sec-head">
              <div>
                <h2>قدم‌های بعدی (پیش‌نمایش فردا و پس‌فردا)</h2>
                <span class="muted">اگر امروز وقت اضافه آوردی، می‌تونی از همین حالا تیکشون بزنی</span>
              </div>
            </div>
            <div class="tm-list">${upcomingPreview.map(t=>taskCard(t,false)).join('')}</div>
          </section>
        `:''}
      `
    }else if(activeView==='subjects'){
      const cards=ALL_SUBJECTS
        .map(sub=>{
          const prio=subjectPriority(sub,p.track)
          const subTasks=a.tasks.filter(t=>t.subject===sub&&!p.skipped[t.id])
          const doneCnt=subTasks.filter(t=>p.done[t.id]).length
          const pct=subTasks.length?Math.round(100*doneCnt/subTasks.length):0
          const meta=SUBJECT_META[sub]||{weight:'',note:''}
          return {sub,prio,total:subTasks.length,done:doneCnt,pct,meta}
        })
        .sort((x,y)=>x.prio-y.prio||y.total-x.total)

      bodyHtml=`
        <section class="tm-section">
          <div class="tm-sec-head">
            <div>
              <h2>نقشهٔ اولویت تمام ۱۶ درس کنکور ۱۴۰۶</h2>
              <span class="muted">چیدمان هوشمند بر اساس رشتهٔ انتخاب‌شده — از بیشترین ضریب تا کمترین آسیب در صورت حذف</span>
            </div>
          </div>
          <div class="tm-subj-grid">
            ${cards.map(c=>{
              const [pLabel,,pCls]=PRIO_LABEL[c.prio]
              return `<article class="tm-subj-card ${pCls}">
                <div class="tm-subj-top">
                  <span class="tm-prio ${pCls}">${pLabel}</span>
                  <span class="tm-weight">${esc(c.meta.weight)}</span>
                </div>
                <h3>${esc(c.sub)}</h3>
                <p>${esc(c.meta.note)}</p>
                <div class="tm-subj-prog">
                  <div class="bar"><span style="width:${c.pct}%"></span></div>
                  <div><span>${fa(c.done)} از ${fa(c.total)} ماموریت</span><b>${fa(c.pct)}٪</b></div>
                </div>
                <a class="tm-subj-link" href="#library/${encodeURIComponent(c.sub)}">باز کردن منابع درس ${icon('chevron-left',15)}</a>
              </article>`
            }).join('')}
          </div>
        </section>
      `
    }else{
      const currentWeek=Math.min(19,Math.floor(a.today/7)+1)
      bodyHtml=`
        <section class="tm-section">
          <div class="tm-sec-head">
            <div>
              <h2>نقشهٔ کامل ۱۹ هفته‌ای تا کنکور ۱۴۰۶</h2>
              <span class="muted">الان در هفتهٔ ${fa(currentWeek)} هستی · هر ماموریتی که زودتر خوندی رو همینجا تیک بزن</span>
            </div>
          </div>
          <div class="tm-phases">
            ${PHASES.map(ph=>{
              const phTasks=a.tasks.filter(t=>!t.custom&&t.week>=ph.weeks[0]&&t.week<=ph.weeks[1]&&!p.skipped[t.id])
              const phDone=phTasks.filter(t=>p.done[t.id]).length
              const phPct=phTasks.length?Math.round(100*phDone/phTasks.length):0
              const open=currentWeek>=ph.weeks[0]&&currentWeek<=ph.weeks[1]
              return `<details class="tm-phase panel" ${open?'open':''}>
                <summary>
                  <div>
                    <span class="tm-phase-range">${ph.range}</span>
                    <h3>${ph.title}</h3>
                    <p>${ph.desc}</p>
                  </div>
                  <div class="tm-phase-stat">
                    <strong>${fa(phPct)}٪</strong>
                    <span>${fa(phDone)} / ${fa(phTasks.length)}</span>
                  </div>
                </summary>
                <div class="tm-list">${phTasks.map(t=>taskCard(t,t.day<a.today&&!p.done[t.id])).join('')}</div>
              </details>`
            }).join('')}
          </div>
        </section>
      `
    }

    host.innerHTML=`
      <div class="tm-head">
        <div>
          <h1>تسک‌مستر هوشمند کنکور ۱۴۰۶</h1>
          <p class="muted">برنامهٔ روزانه و اولویت‌دار برای پوشش ۱۶ درس با کمترین آسیب در روزهای پرمشغله</p>
        </div>
        <div class="tm-head-actions">
          <button type="button" class="btn" id="btnAddTask">${icon('plus',17)} تسک شخصی</button>
          <button type="button" class="btn outline" id="btnPlanCfg" title="تنظیمات تاریخ شروع و ساعت مطالعه">${icon('settings-2',17)} تنظیمات</button>
        </div>
      </div>

      <section class="tm-coach ${a.coach.tone}">
        <div class="tm-coach-main">
          <span class="tm-coach-badge">${icon(a.coach.tone==='warn'?'circle-alert':a.coach.tone==='great'?'trophy':'sparkles',15)} ${a.coach.badge}</span>
          <h2>${a.coach.title}</h2>
          <p>${a.coach.body}</p>
        </div>
        <div class="tm-coach-metrics">
          <div class="tm-metric">
            <strong>${fa(p1Pct)}٪</strong>
            <span>ایمنی ضریب ۴ امروز</span>
          </div>
          <div class="tm-metric">
            <strong>${fa(a.streak)}</strong>
            <span>روز روند پیوسته</span>
          </div>
          <div class="tm-metric">
            <strong>${fa(a.overallPct)}٪</strong>
            <span>پیشرفت کل (${fa(a.totalDone)}/${fa(a.totalActive)})</span>
          </div>
          <div class="tm-metric">
            <strong>${fa(leftDays)}</strong>
            <span>روز تا کنکور</span>
          </div>
        </div>
        <div class="tm-today-bar">
          <div class="bar"><span style="width:${todayPct}%"></span></div>
          <span>پیشرفت امروز: ${fa(todayPct)}٪</span>
        </div>
      </section>

      <div class="tm-controls">
        <div class="chips" role="tablist">
          <button type="button" class="chip ${activeView==='today'?'on':''}" data-view="today">${icon('target',15)} امروز و عقب‌افتاده‌ها</button>
          <button type="button" class="chip ${activeView==='subjects'?'on':''}" data-view="subjects">${icon('layout-grid',15)} نقشهٔ ۱۶ درس</button>
          <button type="button" class="chip ${activeView==='roadmap'?'on':''}" data-view="roadmap">${icon('calendar-days',15)} برنامهٔ ۱۹ هفته‌ای</button>
        </div>
        <div class="tm-track-switch" aria-label="تمرکز رشته">
          <button type="button" data-track="both" aria-pressed="${p.track==='both'}">هر دو (۱۲۷۷+۱۲۷۶)</button>
          <button type="button" data-track="ce" aria-pressed="${p.track==='ce'}">کامپیوتر ۱۲۷۷</button>
          <button type="button" data-track="it" aria-pressed="${p.track==='it'}">فناوری اطلاعات ۱۲۷۶</button>
        </div>
      </div>

      ${bodyHtml}
    `

    $('#btnAddTask',host).onclick=()=>openAddTaskModal(a.today)
    $('#btnPlanCfg',host).onclick=openPlanSettings
    if($('#btnRescue',host))$('#btnRescue',host).onclick=()=>rescueMode(a)
    if($('#btnRealign',host))$('#btnRealign',host).onclick=()=>realignFromToday(a)

    $$('[data-view]',host).forEach(btn=>btn.onclick=()=>{activeView=btn.dataset.view;paint()})
    $$('[data-track]',host).forEach(btn=>btn.onclick=()=>{
      if(p.track===btn.dataset.track)return
      p.track=btn.dataset.track
      p.updated=Date.now()
      save()
      toast(p.track==='it'?'اولویت‌ها برای IT (۱۲۷۶) تنظیم شد: نرم‌افزار و مدیریت حیاتی شدند!':p.track==='ce'?'اولویت‌ها برای کامپیوتر (۱۲۷۷) تنظیم شد!':'اولویت‌ها برای هر دو رشته تنظیم شد.')
      paint()
    })
    $$('[data-toggle]',host).forEach(btn=>btn.onclick=()=>{
      const id=btn.dataset.toggle
      toggleTask(id,taskIndex.get(id)||{priority:2})
    })
    $$('[data-skip]',host).forEach(btn=>btn.onclick=()=>skipTask(btn.dataset.skip))
    $$('[data-del]',host).forEach(btn=>btn.onclick=()=>deleteCustom(btn.dataset.del))
  }

  paint()
}
