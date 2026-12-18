CREATE UNIQUE INDEX `game_accounts_tester_username` ON `game_accounts` (`username`) WHERE site_user GLOB 'playtest:*';
