alter table app_user add column if not exists google_sub varchar(255) unique;
alter table app_user alter column password_hash drop not null;
