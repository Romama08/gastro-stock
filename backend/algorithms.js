// Зважене ковзне середнє: найстаріше спостереження має вагу 1.
export function forecast(values) {
    return values.length ? values.reduce((s, v, i) => s + v * (i + 1), 0) / (values.length * (values.length + 1) / 2) : 0;
}
// Моделювання щоденного споживання за FEFO. Дата придатності включна.
export function plan(batches, daily, dates, reserve = 0) {
    const stock = batches.map(b => ({ ...b, quantity: Number(b.quantity) })).sort((a, b) => a.expiry.localeCompare(b.expiry) || a.id - b.id);
    let deficit = 0, waste = 0, loss = 0;
    for(const date of dates) {

        let need = daily;

        for(const b of stock) {

            if(b.expiry < date) {

                waste += b.quantity;

                loss += b.quantity * Number(b.cost);

                b.quantity = 0;

                continue;

            }

            const used = Math.min(need, b.quantity);

            b.quantity -= used;

            need -= used;

        }

        deficit += need;

    }
    const last = dates.at(-1);
    for(const b of stock) {

        if(b.expiry <= last) {

            waste += b.quantity;

            loss += b.quantity * Number(b.cost);

            b.quantity = 0;

        }

    }
    return { purchase: Math.max(0, deficit + Math.max(0, reserve - stock.reduce((s, b) => s + b.quantity, 0))), waste, loss };
}
