ALTER TABLE `users` ADD COLUMN `password_hash` varchar(255) NULL;
ALTER TABLE `users` ADD CONSTRAINT `users_email_unique` UNIQUE (`email`);
