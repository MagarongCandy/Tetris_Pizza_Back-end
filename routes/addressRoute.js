import express from "express";
import * as addressController from "../controllers/addressController.js";

const router = express.Router();

router.get('/', addressController.getAllAddresses);
router.get('/:id', addressController.getAddressById);
router.get('/user/:id', addressController.getAddressesByUserId);
router.post('/', addressController.postAddress);
router.put('/:id', addressController.putAddress);
router.delete('/:id', addressController.deleteAddress);

export default router;
