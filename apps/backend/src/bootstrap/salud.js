import pool from '../config/database.js';
import {createConsultarSalud} from '../modules/operacion/application/consultar-salud.js';
import {createMysqlHealth} from '../modules/operacion/adapters/outbound/mysql-salud.js';
import {createHealthHttp} from '../modules/operacion/adapters/inbound/http-salud.js';
export const getHealth=createHealthHttp(createConsultarSalud({database:createMysqlHealth(pool),clock:{iso:()=>new Date().toISOString()}}));
