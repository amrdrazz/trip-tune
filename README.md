# Trip Tune API (Node.js + Express + MongoDB)

الباك اند الجديد لـ Trip Tune، مبني من الصفر. كل الـ routes تحت `/api`.

## التشغيل محلياً
1. `npm install`
2. انسخ `.env.example` لـ `.env` واملا `MONGODB_URI` و `JWT_SECRET` (استخدم database جديدة)
3. `npm run seed` (بيحط 100 مكان و10 فنادق، تقدر تشغله أكتر من مرة من غير تكرار)
4. `npm run dev` ثم افتح http://localhost:3000/api/health
5. `npm test` (20 test، بتشتغل على MongoDB مؤقتة من غير ما تحتاج database)

لو `RESEND_API_KEY` فاضي، كود التفعيل بيتطبع في الـ console بدل ما يتبعت إيميل.

## الـ Deploy على Vercel
- ارفع الفولدر على GitHub وركّبه على Vercel
- Environment Variables: `MONGODB_URI`, `JWT_SECRET`, `RESEND_API_KEY`, `CLIENT_ORIGIN` (لينك الفرونت)، و`CRON_SECRET` اختياري
- شغّل `npm run seed` مرة واحدة من جهازك على نفس الـ `MONGODB_URI`
- الـ cron بيمسح الحسابات اللي ماتفعلتش بعد ساعة (`/api/cleanup-users`)
- مهم: ماتجربش على Vercel فعلياً هنا، جربته local بس

## الـ Endpoints
Auth (الباسورد 8 حروف على الأقل، الكود 6 أرقام وبينتهي بعد 10 دقايق)
- `POST /api/auth/register` {email, username, password, personality?}
- `POST /api/auth/verify` {email, code} يرجع token
- `POST /api/auth/resend-code` {email}
- `POST /api/auth/login` {identifier (email أو username), password} يرجع token
- `POST /api/auth/forgot-password` {email} يبعت رابط استعادة (نفس الرد سواء الحساب موجود أو لا)
- `POST /api/auth/reset-password` {token, password} يغيّر كلمة المرور ويرجع token

بعد كده ابعت `Authorization: Bearer <token>`
- `GET /api/users/me`
- `PATCH /api/users/me` {username?, personality?} (personality: creative | social | organized | analytical)

Places
- `GET /api/places?city=&vibe=&tag=&search=&page=&limit=`
- `GET /api/places/cities`
- `GET /api/places/:id`

Hotels
- `GET /api/hotels?city=&minPrice=&maxPrice=&minRating=&page=&limit=`
- `GET /api/hotels/:id`

Plans (rule-based، مش AI)
- `GET /api/plans/cities` المدن المدعومة (8 مدن)
- `POST /api/plans/generate` {city, days 1-4, budget: low|medium|high, interests[]} من غير login
- `POST /api/plans` نفس الـ body، بيولّد الخطة ويحفظها (محتاج login)
- `GET /api/plans` ، `GET /api/plans/:id` ، `DELETE /api/plans/:id`

Other: `GET /api/health`, `GET /api/cleanup-users` (للـ cron بس)

## إزاي الـ Plan بتتبني
الفندق بيتختار حسب الميزانية، والأماكن بتترتب حسب تطابق الـ interests مع الـ tags (+ personality لو المستخدم عامل login) والتقييم، وتتوزع صباح/ظهر/مساء على الأيام. التكلفة تقريبية بالدولار (سعر الفندق + أكل ومواصلات + تذاكر بقيم ثابتة لكل مستوى). لما تحب تحط AI حقيقي، بدّل `src/services/planGenerator.js` بنفس شكل الـ output.

## الفولدرات
`src/config` (env, db) · `models` · `routes` · `controllers` · `middleware` · `services` · `seed` · `api/index.js` (entry بتاع Vercel) · `tests`
