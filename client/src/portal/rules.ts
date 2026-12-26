export const sum = <Item>(items: Item[], value: (item: Item) => number) => items.reduce((total, item) => total + value(item), 0)
