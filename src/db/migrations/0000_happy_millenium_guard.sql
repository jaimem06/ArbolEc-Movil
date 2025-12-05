CREATE TABLE `tb_familia` (
	`id_f` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text(30) NOT NULL,
	`habilitado` integer DEFAULT true
);
--> statement-breakpoint
CREATE TABLE `tb_especie` (
	`id_e` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre_cientifico` text(35) NOT NULL,
	`clasificador` text(50),
	`idFamilia` integer NOT NULL,
	`habilitado` integer DEFAULT true,
	FOREIGN KEY (`idFamilia`) REFERENCES `tb_familia`(`id_f`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `nombre_cientifico` ON `tb_especie` (`nombre_cientifico`);--> statement-breakpoint
CREATE INDEX `idFamilia` ON `tb_especie` (`idFamilia`);--> statement-breakpoint
CREATE TABLE `tb_canton` (
	`id_ca` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text(50) NOT NULL,
	`idProvincia` integer NOT NULL,
	`habilitado` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`idProvincia`) REFERENCES `tb_provincia`(`id_pv`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idProvincia` ON `tb_canton` (`idProvincia`);--> statement-breakpoint
CREATE TABLE `tb_parroquia` (
	`id_pa` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text(100) NOT NULL,
	`idCanton` integer NOT NULL,
	`tipo` text,
	`habilitado` integer DEFAULT true,
	FOREIGN KEY (`idCanton`) REFERENCES `tb_canton`(`id_ca`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `fk_parroquia_canton` ON `tb_parroquia` (`idCanton`);--> statement-breakpoint
CREATE TABLE `tb_provincia` (
	`id_pv` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text(50) NOT NULL,
	`habilitado` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tb_sitio` (
	`id_s` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text(60) NOT NULL,
	`tipo` text(45),
	`acronimoSitio` text(20) NOT NULL,
	`seccion` text(200),
	`idParroquia` integer,
	`habilitado` integer DEFAULT true,
	FOREIGN KEY (`idParroquia`) REFERENCES `tb_parroquia`(`id_pa`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idParroquia` ON `tb_sitio` (`idParroquia`);--> statement-breakpoint
CREATE TABLE `tb_rol` (
	`id_r` text(36) PRIMARY KEY NOT NULL,
	`tipo` text(20) NOT NULL,
	`habilitado` integer DEFAULT true
);
--> statement-breakpoint
CREATE TABLE `tb_tipo_solicitado` (
	`id_ts` text(36) PRIMARY KEY NOT NULL,
	`nombre` text(50) NOT NULL,
	`habilitado` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tb_usuario` (
	`id_u` text(36) PRIMARY KEY NOT NULL,
	`nombre` text(50) NOT NULL,
	`apellido` text(50) NOT NULL,
	`email` text(60) NOT NULL,
	`celular` text(15),
	`contrasena` text NOT NULL,
	`estado_solicitud` text DEFAULT 'pendiente' NOT NULL,
	`habilitado` integer DEFAULT false,
	`fecha_registro` integer DEFAULT (strftime('%s', 'now')),
	`fecha_actualizo` integer,
	`foto` text,
	`idTipoSolicitado` text(36),
	`idRol` text(36) NOT NULL,
	FOREIGN KEY (`idTipoSolicitado`) REFERENCES `tb_tipo_solicitado`(`id_ts`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`idRol`) REFERENCES `tb_rol`(`id_r`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email` ON `tb_usuario` (`email`);--> statement-breakpoint
CREATE INDEX `idRol` ON `tb_usuario` (`idRol`);--> statement-breakpoint
CREATE INDEX `fk_usuario_tipoSolicitado` ON `tb_usuario` (`idTipoSolicitado`);--> statement-breakpoint
CREATE TABLE `tb_arbol` (
	`idInterno` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id_a` text(36) NOT NULL,
	`codigo` text(20) NOT NULL,
	`colectorRegistro` text(75) NOT NULL,
	`idEspecie` integer NOT NULL,
	`idSitio` integer NOT NULL,
	`comentario` text,
	`foto` text,
	`idUsuarioHabilito` text(36) NOT NULL,
	`fechaRegistro` integer DEFAULT (strftime('%s', 'now')),
	`habilitado` integer DEFAULT true,
	`vivo` integer DEFAULT true,
	`arbolVerificado` integer DEFAULT false,
	`fecha_actualizo` integer,
	`reason_deleted` text(300),
	`deleted_at` text,
	`idAdminDeshabilito` text(36),
	FOREIGN KEY (`idEspecie`) REFERENCES `tb_especie`(`id_e`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`idSitio`) REFERENCES `tb_sitio`(`id_s`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`idUsuarioHabilito`) REFERENCES `tb_usuario`(`id_u`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`idAdminDeshabilito`) REFERENCES `tb_usuario`(`id_u`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `id_a_UNIQUE` ON `tb_arbol` (`id_a`);--> statement-breakpoint
CREATE UNIQUE INDEX `codigo_UNIQUE` ON `tb_arbol` (`codigo`);--> statement-breakpoint
CREATE INDEX `idx_arbol_idEspecie` ON `tb_arbol` (`idEspecie`);--> statement-breakpoint
CREATE INDEX `idSitio` ON `tb_arbol` (`idSitio`);--> statement-breakpoint
CREATE INDEX `idUsuarioHabilito` ON `tb_arbol` (`idUsuarioHabilito`);--> statement-breakpoint
CREATE INDEX `idAdminDeshabilito` ON `tb_arbol` (`idAdminDeshabilito`);--> statement-breakpoint
CREATE TABLE `tb_caracteristica` (
	`id_c` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`idArbol` text(36) NOT NULL,
	`idMetaCaracteristica` integer NOT NULL,
	`valor` text(50) NOT NULL,
	`colectorRegistro` text(75),
	`fecha_registro` integer DEFAULT (strftime('%s', 'now')),
	`verificado` integer DEFAULT false,
	`idUsuarioVerifico` text(36),
	`habilitado` integer DEFAULT true,
	FOREIGN KEY (`idArbol`) REFERENCES `tb_arbol`(`id_a`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`idMetaCaracteristica`) REFERENCES `tb_meta_caracteristica`(`id_mc`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`idUsuarioVerifico`) REFERENCES `tb_usuario`(`id_u`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_carac_idArbol` ON `tb_caracteristica` (`idArbol`);--> statement-breakpoint
CREATE INDEX `idMetaCaracteristica` ON `tb_caracteristica` (`idMetaCaracteristica`);--> statement-breakpoint
CREATE INDEX `idUsuarioVerifico` ON `tb_caracteristica` (`idUsuarioVerifico`);--> statement-breakpoint
CREATE TABLE `tb_meta_caracteristica` (
	`id_mc` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key` text(15) NOT NULL,
	`nombre` text(100) NOT NULL,
	`tipo_dato` text(20) NOT NULL,
	`u_medida` text(200),
	`habilitado` integer DEFAULT true
);
--> statement-breakpoint
CREATE UNIQUE INDEX `key` ON `tb_meta_caracteristica` (`key`);--> statement-breakpoint
CREATE TABLE `tb_categoria` (
	`id_ctg` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text(30) NOT NULL,
	`habilitado` integer DEFAULT true
);
--> statement-breakpoint
CREATE TABLE `tb_tipo_categoria` (
	`id_ctgT` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`idCategoria` integer NOT NULL,
	`key` text(25),
	`descripcion` text(60) NOT NULL,
	`enum` text(45),
	`habilitado` integer DEFAULT true,
	FOREIGN KEY (`idCategoria`) REFERENCES `tb_categoria`(`id_ctg`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idCategoria` ON `tb_tipo_categoria` (`idCategoria`);--> statement-breakpoint
CREATE TABLE `tb_conservacion_uicn` (
	`id_uicn` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`estado` text(40) NOT NULL,
	`habilitado` integer DEFAULT true
);
--> statement-breakpoint
CREATE TABLE `tb_descripcion_especie` (
	`id_de` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`idEspecie` integer NOT NULL,
	`habitat` text,
	`idProcedencia` integer NOT NULL,
	`idHabitoCrecimiento` integer NOT NULL,
	`hojas` text,
	`flores` text,
	`frutos` text,
	`semillas` text,
	`distr_geo` text,
	`usos` text,
	`idConservacionUICN` integer,
	`crecimiento_d` real,
	`anatomia_m` text,
	`habilitado` integer DEFAULT true,
	FOREIGN KEY (`idEspecie`) REFERENCES `tb_especie`(`id_e`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`idProcedencia`) REFERENCES `tb_procedencia`(`id_pr`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`idHabitoCrecimiento`) REFERENCES `tb_habito_crecimiento`(`id_hc`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`idConservacionUICN`) REFERENCES `tb_conservacion_uicn`(`id_uicn`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_desc_esp_idEspecie` ON `tb_descripcion_especie` (`idEspecie`);--> statement-breakpoint
CREATE INDEX `idProcedencia` ON `tb_descripcion_especie` (`idProcedencia`);--> statement-breakpoint
CREATE INDEX `idHabitoCrecimiento` ON `tb_descripcion_especie` (`idHabitoCrecimiento`);--> statement-breakpoint
CREATE INDEX `tb_descripcion_especie_ibfk_4` ON `tb_descripcion_especie` (`idConservacionUICN`);--> statement-breakpoint
CREATE TABLE `tb_habito_crecimiento` (
	`id_hc` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`descripcion` text(20) NOT NULL,
	`habilitado` integer DEFAULT true
);
--> statement-breakpoint
CREATE TABLE `tb_procedencia` (
	`id_pr` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text(20) NOT NULL,
	`habilitado` integer DEFAULT true
);
--> statement-breakpoint
CREATE TABLE `tb_favorito_arbol` (
	`id_fv` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`idArbol` text(36) NOT NULL,
	`idUsuario` text(36) NOT NULL,
	`habilitado` integer DEFAULT true,
	`fecha_actualizacion` integer DEFAULT (strftime('%s', 'now')),
	FOREIGN KEY (`idArbol`) REFERENCES `tb_arbol`(`id_a`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`idUsuario`) REFERENCES `tb_usuario`(`id_u`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_fav_idArbol` ON `tb_favorito_arbol` (`idArbol`);--> statement-breakpoint
CREATE INDEX `idUsuario` ON `tb_favorito_arbol` (`idUsuario`);--> statement-breakpoint
CREATE TABLE `tb_formula` (
	`id_formula` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`idEspecie` integer NOT NULL,
	`nombre` text(100) NOT NULL,
	`expresion` text(255) NOT NULL,
	`variables` text(50) NOT NULL,
	`unidad` text(30),
	`densidad` real,
	`rango_inicio` real DEFAULT 0 NOT NULL,
	`rango_fin` real,
	FOREIGN KEY (`idEspecie`) REFERENCES `tb_especie`(`id_e`) ON UPDATE cascade ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `fk_formula_especie` ON `tb_formula` (`idEspecie`);--> statement-breakpoint
CREATE TABLE `tb_grupo_medicion` (
	`id_gm` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text NOT NULL,
	`habilitado` integer DEFAULT true
);
--> statement-breakpoint
CREATE TABLE `tb_inconveniente` (
	`id_i` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`idArbol` text(36) NOT NULL,
	`idTipoCategoria` integer NOT NULL,
	`inforExtra` text(75),
	`fecha_registro` integer DEFAULT (strftime('%s', 'now')),
	`habilitado` integer DEFAULT true,
	FOREIGN KEY (`idArbol`) REFERENCES `tb_arbol`(`id_a`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`idTipoCategoria`) REFERENCES `tb_tipo_categoria`(`id_ctgT`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_inc_idArbol` ON `tb_inconveniente` (`idArbol`);--> statement-breakpoint
CREATE INDEX `idTipoCategoria` ON `tb_inconveniente` (`idTipoCategoria`);--> statement-breakpoint
CREATE TABLE `tb_pseudonimo` (
	`id_ps` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre_comun` text(30) NOT NULL,
	`idEspecie` integer NOT NULL,
	`habilitado` integer DEFAULT true,
	FOREIGN KEY (`idEspecie`) REFERENCES `tb_especie`(`id_e`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_pseudo_idEspecie` ON `tb_pseudonimo` (`idEspecie`);--> statement-breakpoint
CREATE TABLE `tb_servicio_ecosistemico` (
	`id_se` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`idArbol` text(36) NOT NULL,
	`almac_carbono` real NOT NULL,
	`sum_carbono` real NOT NULL,
	`bell_escenica` text NOT NULL,
	`habilitado` integer DEFAULT true,
	FOREIGN KEY (`idArbol`) REFERENCES `tb_arbol`(`id_a`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_serv_idArbol` ON `tb_servicio_ecosistemico` (`idArbol`);--> statement-breakpoint
CREATE VIEW `vw_location` AS 
  SELECT 
    a.id_a,
    a.codigo,
    MAX(CASE WHEN c.idMetaCaracteristica = 2 THEN CAST(c.valor AS REAL) ELSE NULL END) as lng,
    MAX(CASE WHEN c.idMetaCaracteristica = 3 THEN CAST(c.valor AS REAL) ELSE NULL END) as lat,
    a.arbolVerificado
  FROM tb_arbol a
  LEFT JOIN tb_caracteristica c ON a.id_a = c.idArbol
  WHERE c.habilitado = 1 AND a.habilitado = 1
  GROUP BY a.id_a, a.codigo, a.arbolVerificado
;