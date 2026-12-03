-- Royal Stay — database schema (PostgreSQL)
-- Generated from backend/app/models.py. Do not edit by hand; change the models and re-run export_schema.

CREATE TABLE audit_log (
	id SERIAL NOT NULL, 
	user_name VARCHAR(120) NOT NULL, 
	action VARCHAR(40) NOT NULL, 
	entity VARCHAR(60) NOT NULL, 
	detail VARCHAR(500) NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id)
);
CREATE INDEX ix_audit_log_action ON audit_log (action);

CREATE TABLE hotel_settings (
	id INTEGER NOT NULL, 
	name VARCHAR(120) NOT NULL, 
	tagline VARCHAR(160) NOT NULL, 
	description TEXT NOT NULL, 
	logo VARCHAR(300) NOT NULL, 
	phone VARCHAR(40) NOT NULL, 
	email VARCHAR(160) NOT NULL, 
	address VARCHAR(300) NOT NULL, 
	check_in_time VARCHAR(20) NOT NULL, 
	check_out_time VARCHAR(20) NOT NULL, 
	map_embed VARCHAR(500) NOT NULL, 
	gstin VARCHAR(30) NOT NULL, 
	photos JSON NOT NULL, 
	facilities JSON NOT NULL, 
	policies JSON NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE notification_log (
	id SERIAL NOT NULL, 
	recipient VARCHAR(160) NOT NULL, 
	address VARCHAR(160) NOT NULL, 
	event VARCHAR(120) NOT NULL, 
	channel VARCHAR(10) NOT NULL, 
	status VARCHAR(10) NOT NULL, 
	message TEXT NOT NULL, 
	error VARCHAR(300) NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE notification_templates (
	id SERIAL NOT NULL, 
	event VARCHAR(60) NOT NULL, 
	label VARCHAR(120) NOT NULL, 
	audience VARCHAR(10) NOT NULL, 
	email BOOLEAN NOT NULL, 
	sms BOOLEAN NOT NULL, 
	whatsapp BOOLEAN NOT NULL, 
	subject VARCHAR(200) NOT NULL, 
	body TEXT NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (event)
);

CREATE TABLE otp_codes (
	id SERIAL NOT NULL, 
	email VARCHAR(160) NOT NULL, 
	purpose VARCHAR(20) NOT NULL, 
	code_hash VARCHAR(200) NOT NULL, 
	expires_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	used BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id)
);
CREATE INDEX ix_otp_codes_email ON otp_codes (email);

CREATE TABLE room_categories (
	id VARCHAR(40) NOT NULL, 
	name VARCHAR(80) NOT NULL, 
	rate INTEGER NOT NULL, 
	extra_bed INTEGER NOT NULL, 
	max_adults INTEGER NOT NULL, 
	max_children INTEGER NOT NULL, 
	bed_type VARCHAR(60) NOT NULL, 
	size_sqft INTEGER NOT NULL, 
	description TEXT NOT NULL, 
	amenities JSON NOT NULL, 
	images JSON NOT NULL, 
	videos JSON NOT NULL, 
	pano VARCHAR(500) NOT NULL, 
	status VARCHAR(10) NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE services (
	id VARCHAR(40) NOT NULL, 
	name VARCHAR(80) NOT NULL, 
	description TEXT NOT NULL, 
	price INTEGER NOT NULL, 
	unit VARCHAR(40) NOT NULL, 
	image VARCHAR(500) NOT NULL, 
	category VARCHAR(40) NOT NULL, 
	available BOOLEAN NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE users (
	id SERIAL NOT NULL, 
	name VARCHAR(120) NOT NULL, 
	email VARCHAR(160) NOT NULL, 
	phone VARCHAR(20) NOT NULL, 
	password_hash VARCHAR(200) NOT NULL, 
	role VARCHAR(20) NOT NULL, 
	status VARCHAR(10) NOT NULL, 
	verified BOOLEAN NOT NULL, 
	address VARCHAR(300) NOT NULL, 
	city VARCHAR(80) NOT NULL, 
	last_login TIMESTAMP WITHOUT TIME ZONE, 
	created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id)
);
CREATE UNIQUE INDEX ix_users_email ON users (email);
CREATE INDEX ix_users_role ON users (role);

CREATE TABLE coupons (
	code VARCHAR(30) NOT NULL, 
	type VARCHAR(10) NOT NULL, 
	value INTEGER NOT NULL, 
	label VARCHAR(120) NOT NULL, 
	category_id VARCHAR(40), 
	active BOOLEAN NOT NULL, 
	PRIMARY KEY (code), 
	FOREIGN KEY(category_id) REFERENCES room_categories (id)
);

CREATE TABLE rooms (
	no VARCHAR(10) NOT NULL, 
	category_id VARCHAR(40) NOT NULL, 
	floor INTEGER NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	PRIMARY KEY (no), 
	FOREIGN KEY(category_id) REFERENCES room_categories (id)
);
CREATE INDEX ix_rooms_category_id ON rooms (category_id);

CREATE TABLE bookings (
	id SERIAL NOT NULL, 
	code VARCHAR(20), 
	customer_id INTEGER, 
	category_id VARCHAR(40) NOT NULL, 
	room_no VARCHAR(10), 
	check_in DATE NOT NULL, 
	check_out DATE NOT NULL, 
	adults INTEGER NOT NULL, 
	children INTEGER NOT NULL, 
	channel VARCHAR(10) NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	guest_name VARCHAR(120) NOT NULL, 
	guest_email VARCHAR(160) NOT NULL, 
	guest_phone VARCHAR(20) NOT NULL, 
	guest_gender VARCHAR(10) NOT NULL, 
	guest_age INTEGER, 
	guest_address VARCHAR(300) NOT NULL, 
	coupon_code VARCHAR(30), 
	extra_discount INTEGER NOT NULL, 
	total INTEGER NOT NULL, 
	paid INTEGER NOT NULL, 
	refunded INTEGER NOT NULL, 
	pay_method VARCHAR(20) NOT NULL, 
	gateway_order_id VARCHAR(80), 
	created_by VARCHAR(120) NOT NULL, 
	checked_in_at TIMESTAMP WITHOUT TIME ZONE, 
	checked_out_at TIMESTAMP WITHOUT TIME ZONE, 
	cancelled_at TIMESTAMP WITHOUT TIME ZONE, 
	created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(customer_id) REFERENCES users (id), 
	FOREIGN KEY(category_id) REFERENCES room_categories (id), 
	FOREIGN KEY(room_no) REFERENCES rooms (no)
);
CREATE INDEX ix_bookings_category_id ON bookings (category_id);
CREATE INDEX ix_bookings_check_in ON bookings (check_in);
CREATE INDEX ix_bookings_check_out ON bookings (check_out);
CREATE UNIQUE INDEX ix_bookings_code ON bookings (code);
CREATE INDEX ix_bookings_customer_id ON bookings (customer_id);
CREATE INDEX ix_bookings_status ON bookings (status);

CREATE TABLE housekeeping_tasks (
	id SERIAL NOT NULL, 
	room_no VARCHAR(10) NOT NULL, 
	type VARCHAR(60) NOT NULL, 
	assigned_to_id INTEGER, 
	status VARCHAR(25) NOT NULL, 
	completed_at TIMESTAMP WITHOUT TIME ZONE, 
	created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(room_no) REFERENCES rooms (no), 
	FOREIGN KEY(assigned_to_id) REFERENCES users (id)
);
CREATE INDEX ix_housekeeping_tasks_room_no ON housekeeping_tasks (room_no);

CREATE TABLE maintenance_tickets (
	id SERIAL NOT NULL, 
	room_no VARCHAR(10) NOT NULL, 
	issue VARCHAR(500) NOT NULL, 
	priority VARCHAR(10) NOT NULL, 
	reported_by VARCHAR(120) NOT NULL, 
	status VARCHAR(12) NOT NULL, 
	blocked BOOLEAN NOT NULL, 
	resolved_at TIMESTAMP WITHOUT TIME ZONE, 
	created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(room_no) REFERENCES rooms (no)
);
CREATE INDEX ix_maintenance_tickets_room_no ON maintenance_tickets (room_no);

CREATE TABLE additional_guests (
	id SERIAL NOT NULL, 
	booking_id INTEGER NOT NULL, 
	name VARCHAR(120) NOT NULL, 
	age INTEGER, 
	gender VARCHAR(10) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(booking_id) REFERENCES bookings (id) ON DELETE CASCADE
);
CREATE INDEX ix_additional_guests_booking_id ON additional_guests (booking_id);

CREATE TABLE booking_services (
	id SERIAL NOT NULL, 
	booking_id INTEGER NOT NULL, 
	service_id VARCHAR(40) NOT NULL, 
	qty INTEGER NOT NULL, 
	date DATE, 
	unit_price INTEGER NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(booking_id) REFERENCES bookings (id) ON DELETE CASCADE, 
	FOREIGN KEY(service_id) REFERENCES services (id)
);
CREATE INDEX ix_booking_services_booking_id ON booking_services (booking_id);

CREATE TABLE kyc_documents (
	id SERIAL NOT NULL, 
	booking_id INTEGER NOT NULL, 
	doc_type VARCHAR(40) NOT NULL, 
	doc_number VARCHAR(60) NOT NULL, 
	file_path VARCHAR(300), 
	original_name VARCHAR(200) NOT NULL, 
	status VARCHAR(12) NOT NULL, 
	verified_by VARCHAR(120), 
	verified_at TIMESTAMP WITHOUT TIME ZONE, 
	created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (booking_id), 
	FOREIGN KEY(booking_id) REFERENCES bookings (id) ON DELETE CASCADE
);

CREATE TABLE service_requests (
	id SERIAL NOT NULL, 
	booking_id INTEGER NOT NULL, 
	service_id VARCHAR(40) NOT NULL, 
	schedule VARCHAR(40) NOT NULL, 
	details VARCHAR(500) NOT NULL, 
	assigned_to_id INTEGER, 
	status VARCHAR(12) NOT NULL, 
	charge INTEGER NOT NULL, 
	extra BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(booking_id) REFERENCES bookings (id), 
	FOREIGN KEY(service_id) REFERENCES services (id), 
	FOREIGN KEY(assigned_to_id) REFERENCES users (id)
);
CREATE INDEX ix_service_requests_booking_id ON service_requests (booking_id);

CREATE TABLE transactions (
	id SERIAL NOT NULL, 
	code VARCHAR(20), 
	booking_id INTEGER NOT NULL, 
	type VARCHAR(10) NOT NULL, 
	amount INTEGER NOT NULL, 
	method VARCHAR(20) NOT NULL, 
	status VARCHAR(12) NOT NULL, 
	gateway_ref VARCHAR(80), 
	note VARCHAR(300) NOT NULL, 
	created_by VARCHAR(120) NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (code), 
	FOREIGN KEY(booking_id) REFERENCES bookings (id)
);
CREATE INDEX ix_transactions_booking_id ON transactions (booking_id);

