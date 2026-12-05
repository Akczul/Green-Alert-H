export const createMysqlHealth=pool=>({ping:()=>pool.query('SELECT 1')});
