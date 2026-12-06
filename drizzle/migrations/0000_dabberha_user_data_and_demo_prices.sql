create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  role text check (role in ('employee','student')),
  city text,
  home_label text,
  home_lat double precision,
  home_lng double precision,
  default_radius_km numeric not null default 7,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Users read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Users create own profile" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "Users update own profile" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  place_id text not null,
  name text not null,
  category text not null,
  created_at timestamptz not null default now(),
  unique (user_id, place_id)
);
grant select, insert, update, delete on public.favorites to authenticated;
grant all on public.favorites to service_role;
alter table public.favorites enable row level security;
create policy "Users manage own favorites" on public.favorites for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  raw_text text not null default '',
  budget_sar numeric not null default 0,
  time_min integer not null default 0,
  priority text not null default 'balanced' check (priority in ('fast','cheap','balanced')),
  origin_lat double precision,
  origin_lng double precision,
  origin_label text,
  status text not null default 'planned' check (status in ('planned','in_progress','done','cancelled')),
  est_cost_sar numeric not null default 0,
  actual_cost_sar numeric,
  total_minutes integer not null default 0,
  distance_km numeric not null default 0,
  current_step integer not null default 0
);
create index trips_user_created_idx on public.trips (user_id, created_at desc);
grant select, insert, update, delete on public.trips to authenticated;
grant all on public.trips to service_role;
alter table public.trips enable row level security;
create policy "Users manage own trips" on public.trips for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.trip_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  category text not null,
  label text not null
);
create index trip_items_trip_id_idx on public.trip_items (trip_id);
grant select, insert, update, delete on public.trip_items to authenticated;
grant all on public.trip_items to service_role;
alter table public.trip_items enable row level security;
create policy "Users manage items of own trips" on public.trip_items for all to authenticated
  using (trip_id in (select id from public.trips where user_id = (select auth.uid())))
  with check (trip_id in (select id from public.trips where user_id = (select auth.uid())));

create table public.trip_stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  order_index integer not null,
  category text not null,
  place_id text,
  name text not null,
  lat double precision,
  lng double precision,
  price_level smallint,
  est_cost_sar numeric not null default 0,
  is_approx boolean not null default false,
  visit_min integer not null default 0,
  drive_min integer not null default 0,
  why text,
  arrived_at timestamptz
);
create index trip_stops_trip_id_idx on public.trip_stops (trip_id, order_index);
grant select, insert, update, delete on public.trip_stops to authenticated;
grant all on public.trip_stops to service_role;
alter table public.trip_stops enable row level security;
create policy "Users manage stops of own trips" on public.trip_stops for all to authenticated
  using (trip_id in (select id from public.trips where user_id = (select auth.uid())))
  with check (trip_id in (select id from public.trips where user_id = (select auth.uid())));

create table public.postponed (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  label text not null,
  category text not null,
  from_trip_id uuid references public.trips(id) on delete set null,
  created_at timestamptz not null default now()
);
create index postponed_user_created_idx on public.postponed (user_id, created_at desc);
create index postponed_from_trip_idx on public.postponed (from_trip_id);
grant select, insert, update, delete on public.postponed to authenticated;
grant all on public.postponed to service_role;
alter table public.postponed enable row level security;
create policy "Users manage own postponed items" on public.postponed for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  trip_id uuid references public.trips(id) on delete set null,
  amount_sar numeric not null check (amount_sar >= 0),
  category text not null,
  merchant text,
  spent_at timestamptz not null default now(),
  source text not null default 'manual' check (source in ('manual','shortcut','trip_estimate'))
);
create index expenses_user_spent_idx on public.expenses (user_id, spent_at desc);
create index expenses_trip_id_idx on public.expenses (trip_id);
grant select, insert, update, delete on public.expenses to authenticated;
grant all on public.expenses to service_role;
alter table public.expenses enable row level security;
create policy "Users manage own expenses" on public.expenses for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Demo price database
create table public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  chain text,
  category text not null check (category in ('supermarket','gift','coffee','pharmacy','bakery')),
  place_id text unique,
  lat double precision not null,
  lng double precision not null,
  price_level smallint not null check (price_level between 1 and 4)
);
create index stores_category_idx on public.stores (category);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null unique,
  aliases text[] not null default '{}',
  unit text
);

create table public.prices (
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  price_sar numeric not null check (price_sar >= 0),
  updated_at timestamptz not null default now(),
  primary key (store_id, product_id)
);
create index prices_product_id_idx on public.prices (product_id);

create table public.weekly_offers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  title_ar text not null,
  discount_pct numeric check (discount_pct > 0 and discount_pct < 100),
  offer_price_sar numeric check (offer_price_sar >= 0),
  valid_from date not null,
  valid_to date not null,
  source_note text
);
create index weekly_offers_store_id_idx on public.weekly_offers (store_id);
create index weekly_offers_product_id_idx on public.weekly_offers (product_id);

grant select on public.stores, public.products, public.prices, public.weekly_offers to authenticated;
grant all on public.stores, public.products, public.prices, public.weekly_offers to service_role;
alter table public.stores enable row level security;
alter table public.products enable row level security;
alter table public.prices enable row level security;
alter table public.weekly_offers enable row level security;
create policy "Signed-in users read stores" on public.stores for select to authenticated using (true);
create policy "Signed-in users read products" on public.products for select to authenticated using (true);
create policy "Signed-in users read prices" on public.prices for select to authenticated using (true);
create policy "Signed-in users read offers" on public.weekly_offers for select to authenticated using (true);

insert into public.stores (name, chain, category, place_id, lat, lng, price_level) values
  ('سوبرماركت الحي', null, 'supermarket', 'demo-sm-1', 24.8362, 46.6781, 2),
  ('بنده النرجس', 'بنده', 'supermarket', 'demo-sm-2', 24.8291, 46.6702, 3),
  ('أسواق النرجس', 'أسواق النرجس', 'supermarket', 'demo-sm-3', 24.8475, 46.6928, 1),
  ('هايبر الياسمين', 'هايبر الياسمين', 'supermarket', 'demo-sm-4', 24.8214, 46.6447, 2),
  ('تموينات الملقا', null, 'supermarket', 'demo-sm-5', 24.8102, 46.6165, 4),
  ('متجر هدايا', null, 'gift', 'demo-gf-1', 24.8318, 46.6839, 2),
  ('هدايا الورد', null, 'gift', 'demo-gf-2', 24.8256, 46.6611, 3),
  ('سوق الهدايا', null, 'gift', 'demo-gf-3', 24.8521, 46.7014, 1),
  ('ركن الهدايا', null, 'gift', 'demo-gf-4', 24.8043, 46.6392, 2),
  ('بوتيك الياسمين', null, 'gift', 'demo-gf-5', 24.8187, 46.6503, 4),
  ('كوفي على الطريق', null, 'coffee', 'demo-cf-1', 24.8339, 46.6752, 2),
  ('قهوة الحي', null, 'coffee', 'demo-cf-2', 24.8412, 46.6893, 1),
  ('كوفي المحطة', null, 'coffee', 'demo-cf-3', 24.8301, 46.6815, 3),
  ('محمصة النرجس', null, 'coffee', 'demo-cf-4', 24.8448, 46.6722, 3),
  ('كوفي الصحافة', null, 'coffee', 'demo-cf-5', 24.8031, 46.6358, 2),
  ('صيدلية الحي', null, 'pharmacy', 'demo-ph-1', 24.8351, 46.6808, 2),
  ('صيدلية النرجس', null, 'pharmacy', 'demo-ph-2', 24.8436, 46.6651, 1),
  ('صيدلية الملقا', null, 'pharmacy', 'demo-ph-3', 24.8089, 46.6127, 3),
  ('مخبز الحي', null, 'bakery', 'demo-bk-1', 24.8344, 46.6769, 1),
  ('مخبز الياسمين', null, 'bakery', 'demo-bk-2', 24.8229, 46.6468, 2),
  ('فرن الصحافة', null, 'bakery', 'demo-bk-3', 24.8017, 46.6331, 2);

create temporary table seed_products (name_ar text, aliases text[], unit text, base numeric) on commit drop;
insert into seed_products values
  ('حليب', '{حليب طازج,حليب كامل الدسم}', '٢ لتر', 11),
  ('بيض', '{بيضات,طبق بيض}', '١٥ حبة', 12),
  ('خبز', '{صامولي,توست,خبز توست}', 'كيس', 4),
  ('رز', '{أرز,تمن,رز بسمتي}', '٥ كجم', 42),
  ('ماء', '{مويه,موية,مياه,كرتون ماء}', 'كرتون ٤٠ حبة', 14),
  ('لبن', '{لبن طازج,عيران}', '١ لتر', 6),
  ('جبن', '{جبنة,جبن أبيض}', '٥٠٠ جم', 16),
  ('سكر', '{}', '٢ كجم', 9),
  ('دجاج', '{دجاجة,فراخ}', '١ كجم', 17),
  ('زيت', '{زيت طبخ,زيت نباتي}', '١٫٥ لتر', 19),
  ('شاي', '{شاهي,شاي أحمر}', '١٠٠ كيس', 13),
  ('تمر', '{تمور}', '١ كجم', 22),
  ('طماطم', '{طماط,بندورة}', '١ كجم', 5),
  ('خيار', '{}', '١ كجم', 4.5),
  ('بصل', '{}', '١ كجم', 3.5),
  ('بطاطس', '{بطاط,بطاطا}', '١ كجم', 4),
  ('موز', '{}', '١ كجم', 6),
  ('تفاح', '{}', '١ كجم', 8),
  ('زبادي', '{روب}', '٦ حبات', 7),
  ('زبدة', '{زبده}', '٤٠٠ جم', 18),
  ('ملح', '{}', '٧٠٠ جم', 2),
  ('مكرونة', '{معكرونة,باستا}', '٥٠٠ جم', 4),
  ('طحين', '{دقيق}', '٢ كجم', 8),
  ('قهوة عربية', '{قهوة سعودية,بن}', '٢٥٠ جم', 28),
  ('عصير', '{عصير برتقال}', '١ لتر', 7),
  ('تونة', '{تونه}', '٣ علب', 15),
  ('صابون', '{صابون يدين}', '٥٠٠ مل', 10),
  ('مناديل', '{مناديل ورقية,فاين}', '١٠ علب', 20),
  ('منظف غسيل', '{صابون غسيل,مسحوق غسيل}', '٣ كجم', 36),
  ('شامبو', '{}', '٤٠٠ مل', 18);

insert into public.products (name_ar, aliases, unit) select name_ar, aliases, unit from seed_products;

insert into public.prices (store_id, product_id, price_sar)
select s.id, p.id,
  round(sp.base * (0.82 + s.price_level * 0.08) * (1 + (abs(hashtext(s.place_id || sp.name_ar)) % 9 - 4) / 100.0) * 4) / 4
from public.stores s
cross join seed_products sp
join public.products p on p.name_ar = sp.name_ar
where s.category = 'supermarket'
  and not (s.place_id <> 'demo-sm-1' and abs(hashtext(sp.name_ar || s.place_id)) % 13 = 0);

update public.prices set price_sar = 11
where store_id = (select id from public.stores where place_id = 'demo-sm-1')
  and product_id = (select id from public.products where name_ar = 'حليب');

insert into public.weekly_offers (store_id, product_id, title_ar, discount_pct, offer_price_sar, valid_from, valid_to, source_note) values
  ((select id from public.stores where place_id = 'demo-sm-1'), (select id from public.products where name_ar = 'حليب'), 'حليب ٢ لتر', null, 9.5, current_date - 2, current_date + 5, 'عرض تجريبي للعرض فقط'),
  ((select id from public.stores where place_id = 'demo-gf-2'), null, 'بوكيه ورد', 15, null, current_date - 1, current_date + 6, 'عرض تجريبي للعرض فقط'),
  ((select id from public.stores where place_id = 'demo-sm-3'), (select id from public.products where name_ar = 'بيض'), 'بيض ١٥ حبة', 10, null, current_date - 3, current_date + 4, 'عرض تجريبي للعرض فقط'),
  ((select id from public.stores where place_id = 'demo-cf-2'), null, 'قهوة اليوم', 20, null, current_date, current_date + 6, 'عرض تجريبي للعرض فقط'),
  ((select id from public.stores where place_id = 'demo-sm-2'), (select id from public.products where name_ar = 'رز'), 'رز ٥ كجم', 12, null, current_date - 1, current_date + 5, 'عرض تجريبي للعرض فقط'),
  ((select id from public.stores where place_id = 'demo-sm-4'), (select id from public.products where name_ar = 'خبز'), 'خبز', null, 2, current_date - 10, current_date - 1, 'عرض تجريبي منتهي');