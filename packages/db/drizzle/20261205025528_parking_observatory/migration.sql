CREATE TYPE "parking_sync_status" AS ENUM('running', 'success', 'failed');--> statement-breakpoint
CREATE TABLE "bicycle_parking" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "bicycle_parking_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"run_id" integer NOT NULL,
	"osm_type" text NOT NULL,
	"osm_id" bigint NOT NULL,
	"osm_version" integer,
	"osm_timestamp" timestamp with time zone,
	"name" text,
	"parking_type" text,
	"capacity" integer,
	"capacity_raw" text,
	"access" text,
	"access_class" text NOT NULL,
	"covered" text,
	"indoor" text,
	"fee" text,
	"lit" text,
	"surveillance" text,
	"operator" text,
	"operator_type" text,
	"ownership" text,
	"opening_hours" text,
	"maxstay" text,
	"cargo_bike" text,
	"cargo_capacity" integer,
	"geom_kind" text NOT NULL,
	"geom" geometry(Geometry,4326) NOT NULL,
	"geom_m" geometry(Geometry,31985) NOT NULL,
	"point_rep" geometry(Point,4326) NOT NULL,
	"point_m" geometry(Point,31985) NOT NULL,
	"in_municipality" boolean NOT NULL,
	"neighborhood_id" integer,
	"neighborhood_conflict" boolean DEFAULT false NOT NULL,
	"distance_to_edge_m" double precision NOT NULL,
	"tags" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bicycle_parking_osm_unique" UNIQUE("osm_type","osm_id")
);
--> statement-breakpoint
CREATE TABLE "parking_destination" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "parking_destination_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"osm_type" text NOT NULL,
	"osm_id" bigint NOT NULL,
	"name" text,
	"categories" text[] NOT NULL,
	"geom" geometry(Geometry,4326) NOT NULL,
	"geom_m" geometry(Geometry,31985) NOT NULL,
	"point_rep" geometry(Point,4326) NOT NULL,
	"point_m" geometry(Point,31985) NOT NULL,
	"geom_kind" text NOT NULL,
	"distance_method" text,
	"in_municipality" boolean NOT NULL,
	"neighborhood_id" integer,
	"distance_to_edge_m" double precision NOT NULL,
	"tags" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "parking_destination_osm_unique" UNIQUE("osm_type","osm_id")
);
--> statement-breakpoint
CREATE TABLE "parking_destination_entrance" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "parking_destination_entrance_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"destination_id" integer NOT NULL,
	"osm_id" bigint NOT NULL,
	"access" text,
	"eligible" boolean NOT NULL,
	"geom" geometry(Point,4326) NOT NULL,
	"point_m" geometry(Point,31985) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "parking_municipality" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "parking_municipality_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"osm_relation_id" bigint NOT NULL UNIQUE,
	"name" text NOT NULL,
	"uf" text NOT NULL,
	"srid_metric" integer NOT NULL,
	"geom" geometry(MultiPolygon,4326) NOT NULL,
	"geom_m" geometry(MultiPolygon,31985) NOT NULL,
	"area_km2" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "parking_neighborhood" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "parking_neighborhood_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"municipality_id" integer NOT NULL,
	"osm_type" text NOT NULL,
	"osm_id" bigint NOT NULL,
	"name" text NOT NULL,
	"admin_level" integer,
	"geom" geometry(MultiPolygon,4326) NOT NULL,
	"geom_m" geometry(MultiPolygon,31985) NOT NULL,
	"area_km2" double precision NOT NULL,
	"tags" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "parking_neighborhood_osm_unique" UNIQUE("municipality_id","osm_type","osm_id")
);
--> statement-breakpoint
CREATE TABLE "parking_street_clip" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "parking_street_clip_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"street_id" integer NOT NULL,
	"neighborhood_id" integer,
	"geom_m" geometry(Geometry,31985) NOT NULL,
	"length_m" double precision NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "parking_street_clip_unique" UNIQUE("street_id","neighborhood_id")
);
--> statement-breakpoint
CREATE TABLE "parking_street_segment" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "parking_street_segment_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"osm_id" bigint NOT NULL UNIQUE,
	"name" text,
	"highway_class" text NOT NULL,
	"service_type" text,
	"geom" geometry(LineString,4326) NOT NULL,
	"geom_m" geometry(LineString,31985) NOT NULL,
	"length_m" double precision NOT NULL,
	"length_in_municipality_m" double precision NOT NULL,
	"in_municipality" boolean NOT NULL,
	"tags" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "parking_sync_run" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "parking_sync_run_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"municipality" text NOT NULL,
	"status" "parking_sync_status" DEFAULT 'running'::"parking_sync_status" NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"source" text,
	"source_as_of" timestamp with time zone,
	"methodology_version" text NOT NULL,
	"buffer_m" integer NOT NULL,
	"report" jsonb,
	"error" text,
	"triggered_by" text
);
--> statement-breakpoint
CREATE INDEX "bicycle_parking_geom_idx" ON "bicycle_parking" USING gist ("geom");--> statement-breakpoint
CREATE INDEX "bicycle_parking_point_m_idx" ON "bicycle_parking" USING gist ("point_m");--> statement-breakpoint
CREATE INDEX "bicycle_parking_municipality_idx" ON "bicycle_parking" ("in_municipality");--> statement-breakpoint
CREATE INDEX "bicycle_parking_neighborhood_idx" ON "bicycle_parking" ("neighborhood_id");--> statement-breakpoint
CREATE INDEX "parking_destination_geom_idx" ON "parking_destination" USING gist ("geom");--> statement-breakpoint
CREATE INDEX "parking_destination_point_m_idx" ON "parking_destination" USING gist ("point_m");--> statement-breakpoint
CREATE INDEX "parking_destination_municipality_idx" ON "parking_destination" ("in_municipality");--> statement-breakpoint
CREATE INDEX "parking_destination_neighborhood_idx" ON "parking_destination" ("neighborhood_id");--> statement-breakpoint
CREATE INDEX "parking_destination_entrance_geom_idx" ON "parking_destination_entrance" USING gist ("geom");--> statement-breakpoint
CREATE INDEX "parking_destination_entrance_point_m_idx" ON "parking_destination_entrance" USING gist ("point_m");--> statement-breakpoint
CREATE INDEX "parking_destination_entrance_destination_idx" ON "parking_destination_entrance" ("destination_id");--> statement-breakpoint
CREATE INDEX "parking_destination_entrance_osm_idx" ON "parking_destination_entrance" ("osm_id");--> statement-breakpoint
CREATE INDEX "parking_municipality_geom_idx" ON "parking_municipality" USING gist ("geom");--> statement-breakpoint
CREATE INDEX "parking_neighborhood_geom_idx" ON "parking_neighborhood" USING gist ("geom");--> statement-breakpoint
CREATE INDEX "parking_neighborhood_geom_m_idx" ON "parking_neighborhood" USING gist ("geom_m");--> statement-breakpoint
CREATE INDEX "parking_street_clip_geom_m_idx" ON "parking_street_clip" USING gist ("geom_m");--> statement-breakpoint
CREATE INDEX "parking_street_clip_neighborhood_idx" ON "parking_street_clip" ("neighborhood_id");--> statement-breakpoint
CREATE INDEX "parking_street_segment_geom_idx" ON "parking_street_segment" USING gist ("geom");--> statement-breakpoint
CREATE INDEX "parking_street_segment_geom_m_idx" ON "parking_street_segment" USING gist ("geom_m");--> statement-breakpoint
CREATE INDEX "parking_street_segment_class_idx" ON "parking_street_segment" ("highway_class");--> statement-breakpoint
CREATE INDEX "parking_street_segment_municipality_idx" ON "parking_street_segment" ("in_municipality");--> statement-breakpoint
ALTER TABLE "bicycle_parking" ADD CONSTRAINT "bicycle_parking_run_id_parking_sync_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "parking_sync_run"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "bicycle_parking" ADD CONSTRAINT "bicycle_parking_neighborhood_id_parking_neighborhood_id_fkey" FOREIGN KEY ("neighborhood_id") REFERENCES "parking_neighborhood"("id");--> statement-breakpoint
ALTER TABLE "parking_destination" ADD CONSTRAINT "parking_destination_6KgTABxSf7Ty_fkey" FOREIGN KEY ("neighborhood_id") REFERENCES "parking_neighborhood"("id");--> statement-breakpoint
ALTER TABLE "parking_destination_entrance" ADD CONSTRAINT "parking_destination_entrance_XR2Vg1z00eqr_fkey" FOREIGN KEY ("destination_id") REFERENCES "parking_destination"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "parking_neighborhood" ADD CONSTRAINT "parking_neighborhood_2cqbnJH27uPs_fkey" FOREIGN KEY ("municipality_id") REFERENCES "parking_municipality"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "parking_street_clip" ADD CONSTRAINT "parking_street_clip_street_id_parking_street_segment_id_fkey" FOREIGN KEY ("street_id") REFERENCES "parking_street_segment"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "parking_street_clip" ADD CONSTRAINT "parking_street_clip_SWlZmAsFL7O8_fkey" FOREIGN KEY ("neighborhood_id") REFERENCES "parking_neighborhood"("id") ON DELETE CASCADE;