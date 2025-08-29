import express from 'express';

const router = express.Router();

import * as adminController from '../../../controllers/admin/admin.controller.js';

// Country Route
router.route('/country/add').post(adminController.createCountry);
router.route('/country/list').get(adminController.getCountries);
router.route('/country/:id').get(adminController.getCountryById);
router.route('/country/update/:id').put(adminController.editCountry);
router.route('/country/delete/:id').delete(adminController.deleteCountry);

// State Route
router.route('/state/add').post(adminController.addState);
router.route('/state/list').get(adminController.getStates);
router.route('/state/:id').get(adminController.getStateById);
router.route('/state/update/:id').put(adminController.updateState);
router.route('/state/delete/:id').delete(adminController.deleteState);

// City/Province Route
router.route('/city/add').post(adminController.addCity);
router.route('/city/list').get(adminController.getCities);
router.route('/city/:id').get(adminController.getCityById);
router.route('/city/update/:id').put(adminController.updateCity);
router.route('/city/delete/:id').delete(adminController.deleteCity);

export default router;
