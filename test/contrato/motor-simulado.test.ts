/** El motor simulado aprueba la suite de contrato, con un reloj que no espera de verdad. */
import { MotorSimulado } from '../../src/ejecuciones/infraestructura/motores/simulado/motor-simulado.ts';
import { RelojDePrueba } from '../ejecuciones/dobles.ts';
import { probarContratoDeMotor } from './motor-de-navegador.ts';

probarContratoDeMotor('motor simulado', (sitio) => new MotorSimulado(sitio, new RelojDePrueba()));
