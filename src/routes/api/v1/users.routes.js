import express from 'express';

const router = express.Router();

// TODO: Import user controllers
import { getUsers } from '../../../controllers/users/users.controller.js';

router.get('/', getUsers);

export default router;
