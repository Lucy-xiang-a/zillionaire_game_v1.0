CREATE TABLE `local_tunnel_invite` (
	`slot` integer PRIMARY KEY NOT NULL,
	`launch` text NOT NULL,
	`origin` text NOT NULL,
	`expires` integer NOT NULL
);
