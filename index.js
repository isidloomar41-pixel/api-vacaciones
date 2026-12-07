require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Revisar que la API está viva
app.get('/', (req, res) => {
  res.json({ ok: true, mensaje: 'API de vacaciones funcionando' });
});

// 1) Consultar días libres de un empleado (reemplaza "Obtener días libres")
app.get('/dias-libres/:email', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, email, vacation_days, sick_days, autorizacion, folio FROM dias_libres WHERE email = $1',
      [req.params.email]
    );
    if (rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Empleado no encontrado' });
    }
    res.json({ ok: true, ...rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: 'Error en el servidor' });
  }
});

// 2) Marcar la solicitud como pendiente (cuando se envía a Recursos Humanos)
app.post('/solicitudes/pendiente', async (req, res) => {
  try {
    const { email } = req.body;
    const { rows } = await pool.query(
      "UPDATE dias_libres SET autorizacion = 'pendiente', folio = NULL WHERE email = $1 RETURNING email, autorizacion",
      [email]
    );
    if (rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Empleado no encontrado' });
    }
    res.json({ ok: true, ...rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: 'Error en el servidor' });
  }
});

// 3) Autorizar: genera folio, descuenta días y guarda la autorización
app.post('/solicitudes/autorizar', async (req, res) => {
  try {
    const { email, dias } = req.body;
    const diasNum = Number(dias);
    if (!email || !Number.isInteger(diasNum) || diasNum <= 0) {
      return res.status(400).json({ ok: false, error: 'Datos inválidos' });
    }

    const folio = `VAC-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase()}`;

    const { rows } = await pool.query(
      `UPDATE dias_libres
       SET vacation_days = vacation_days - $2,
           autorizacion = 'aprobada',
           folio = $3
       WHERE email = $1 AND vacation_days >= $2
       RETURNING email, vacation_days, autorizacion, folio`,
      [email, diasNum, folio]
    );

    if (rows.length === 0) {
      return res.status(400).json({ ok: false, error: 'Empleado no encontrado o sin días suficientes' });
    }
    res.json({ ok: true, ...rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: 'Error en el servidor' });
  }
});

// 4) Rechazar: guarda la autorización como rechazada
app.post('/solicitudes/rechazar', async (req, res) => {
  try {
    const { email } = req.body;
    const { rows } = await pool.query(
      "UPDATE dias_libres SET autorizacion = 'rechazada', folio = NULL WHERE email = $1 RETURNING email, autorizacion",
      [email]
    );
    if (rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Empleado no encontrado' });
    }
    res.json({ ok: true, ...rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: 'Error en el servidor' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API corriendo en el puerto ${PORT}`));