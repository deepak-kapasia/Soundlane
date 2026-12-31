import axios from "axios";
import { apiBase } from "./config";
export const axiosInstance = axios.create({ baseURL: apiBase, timeout: 60000 });
