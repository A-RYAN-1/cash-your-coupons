import React, { useState, useEffect, useCallback } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import {
  listMyCoupons,
  listPurchases,
  listSales,
  listExchanges,
  withdrawCoupon,
  acceptExchange,
  declineExchange,
  cancelExchange,
} from "../api";
import { showError, showSuccess, confirmAction } from "../notify";
import {
  Button,
  CouponCard,
  EmptyState,
  ErrorState,
  ListSkeleton,
  OrderCard,
  Pill,
  Page,
  RatingSheet,
  Screen,
  Segmented,
} from "../ui";
import { space } from "../theme";

const STATUS_LABEL = {
  pending: "Waiting for an answer",
  accepted: "Swapped",
  declined: "Declined",
  cancelled: "Cancelled",
};
const STATUS_TONE = { pending: "warn", accepted: "good", declined: "bad" };

// Rate the other side of a finished deal, or what was already given.
const RateAction = ({ given, who, onPress }) =>
  given ? (
    <Pill label={`You rated ${given} of 5`} />
  ) : (
    <Button
      small
      variant="secondary"
      icon="star-outline"
      label={`Rate ${who}`}
      onPress={onPress}
    />
  );

// One exchange offer, worded from the viewer's side, with the actions that side may take.
const OfferCard = ({ offer, onAnswer, onRate }) => {
  const sent = offer.role === "offered";
  const give = sent ? offer.offered : offer.requested;
  const get = sent ? offer.requested : offer.offered;
  const pendingActions =
    offer.status !== "pending" ? null : sent ? (
      <Button
        small
        variant="secondary"
        label="Cancel offer"
        onPress={() => onAnswer(cancelExchange, offer, "Offer cancelled.")}
      />
    ) : (
      <View style={styles.actions}>
        <Button
          small
          variant="secondary"
          label="Decline"
          onPress={() => onAnswer(declineExchange, offer, "Offer declined.")}
        />
        <Button
          small
          label="Accept"
          onPress={() =>
            onAnswer(
              acceptExchange,
              offer,
              `Exchanged. ${offer.offered.name} is yours.`,
              {
                title: "Accept this exchange",
                message: `Give up "${offer.requested.name}" and take "${offer.offered.name}"? This cannot be undone.`,
                confirm: "Accept",
              },
            )
          }
        />
      </View>
    );
  let code = null;
  let note = null;
  if (offer.status === "accepted") {
    if (offer.receivedCode) {
      code = {
        label: `Voucher code for ${get.name}`,
        value: offer.receivedCode,
      };
    } else {
      note = `The other person did not add a voucher code for ${get.name}.`;
    }
  }
  return (
    <OrderCard
      name={get.name}
      category={get.category}
      value={get.value}
      verb={sent ? `You offered ${give.name} on` : `Offered for ${give.name} on`}
      date={offer.createdAt}
      status={STATUS_LABEL[offer.status]}
      tone={STATUS_TONE[offer.status]}
      action={
        offer.status === "accepted" ? (
          <RateAction
            given={offer.myRating}
            who="swap"
            onPress={() =>
              onRate({
                deal: { exchangeId: offer.id },
                who: "other person",
                name: get.name,
              })
            }
          />
        ) : (
          pendingActions
        )
      }
      code={code}
      note={note}
    />
  );
};

const OrdersScreen = () => {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [bought, setBought] = useState([]);
  const [sold, setSold] = useState([]);
  const [selling, setSelling] = useState([]);
  const [offers, setOffers] = useState([]);
  const [tab, setTab] = useState("bought");
  const [refreshing, setRefreshing] = useState(false);
  const [rating, setRating] = useState(null);

  const load = useCallback(async () => {
    try {
      const [purchases, sales, listed, exchanges] = await Promise.all([
        listPurchases(),
        listSales(),
        listMyCoupons(),
        listExchanges(),
      ]);
      setFailed(false);
      setBought(purchases);
      setSold(sales);
      setSelling(listed);
      setOffers(exchanges);
    } catch (error) {
      showError(error.message);
      setFailed(true);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    // Load on mount; the loader sets state only after the requests return.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const withdraw = async (coupon) => {
    const confirmed = await confirmAction(
      "Withdraw listing",
      `Remove "${coupon.name}" from sale? Buyers will no longer see it.`,
      "Withdraw",
    );
    if (!confirmed) return;
    try {
      await withdrawCoupon(coupon.id);
      setSelling((list) => list.filter((c) => c.id !== coupon.id));
      showSuccess(`${coupon.name} is no longer listed.`);
    } catch (error) {
      showError(error.message);
    }
  };

  // Accept, decline or cancel. An answer can change coupons too, so reload everything, also on a
  // failure (the other side may have answered first).
  const answer = async (call, offer, done, ask) => {
    if (ask && !(await confirmAction(ask.title, ask.message, ask.confirm)))
      return;
    try {
      await call(offer.id);
      showSuccess(done);
    } catch (error) {
      showError(error.message);
    }
    await load();
  };

  const pending = offers.filter((offer) => offer.status === "pending").length;

  if (!ready) {
    return (
      <Screen title="Orders">
        <ListSkeleton count={3} />
      </Screen>
    );
  }

  return (
    <Screen title="Orders" subtitle="Everything you bought, sold or swapped">
      <Page
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        {failed ? (
          <ErrorState
            title="Could not load your orders"
            text="Check your connection and try again."
            onRetry={load}
          />
        ) : null}
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "bought", label: `Bought (${bought.length})` },
            { value: "selling", label: `Selling (${selling.length})` },
            { value: "sold", label: `Sold (${sold.length})` },
            {
              value: "offers",
              label: pending > 0 ? `Offers (${pending})` : "Offers",
            },
          ]}
        />

        {tab === "bought" ? (
          bought.length === 0 ? (
            <EmptyState
              title="No purchases yet"
              text="Coupons you buy appear here with their voucher code."
            />
          ) : (
            bought.map((purchase) => (
              <OrderCard
                key={purchase.id}
                name={purchase.couponName}
                value={purchase.couponValue}
                verb="Bought on"
                date={purchase.createdAt}
                status="Paid"
                tone="good"
                action={
                  <RateAction
                    given={purchase.myRating}
                    who="seller"
                    onPress={() =>
                      setRating({
                        deal: { purchaseId: purchase.id },
                        who: "seller",
                        name: purchase.couponName,
                      })
                    }
                  />
                }
                code={
                  purchase.voucherCode
                    ? { label: "Voucher code", value: purchase.voucherCode }
                    : null
                }
                note={
                  purchase.voucherCode
                    ? null
                    : "The seller did not add a voucher code. Ask them for it."
                }
              />
            ))
          )
        ) : tab === "selling" ? (
          selling.length === 0 ? (
            <EmptyState
              title="Nothing listed"
              text="Coupons you list on the Sell tab appear here until someone buys them."
            />
          ) : (
            selling.map((coupon) => (
              <CouponCard
                key={coupon.id}
                coupon={coupon}
                code={
                  coupon.voucherCode
                    ? {
                        label:
                          "Your voucher code (hidden from buyers until they pay)",
                        value: coupon.voucherCode,
                      }
                    : null
                }
                action={
                  coupon.underReview ? (
                    <Pill label="Reported, hidden while under review" tone="warn" />
                  ) : (
                    <Button
                      small
                      variant="danger"
                      label="Withdraw"
                      onPress={() => withdraw(coupon)}
                    />
                  )
                }
              />
            ))
          )
        ) : tab === "sold" ? (
          sold.length === 0 ? (
            <EmptyState
              title="Nothing sold yet"
              text="When someone buys one of your coupons it moves here."
            />
          ) : (
            sold.map((sale) => (
              <OrderCard
                key={sale.id}
                name={sale.couponName}
                value={sale.couponValue}
                verb="Sold on"
                date={sale.soldAt}
                status="Sold"
                tone="good"
                action={
                  <RateAction
                    given={sale.myRating}
                    who="buyer"
                    onPress={() =>
                      setRating({
                        deal: { purchaseId: sale.id },
                        who: "buyer",
                        name: sale.couponName,
                      })
                    }
                  />
                }
              />
            ))
          )
        ) : offers.length === 0 ? (
          <EmptyState
            title="No offers"
            text="Offer a swap from the Exchange tab. Offers you send and receive appear here."
          />
        ) : (
          offers.map((offer) => (
            <OfferCard
              key={offer.id}
              offer={offer}
              onAnswer={answer}
              onRate={setRating}
            />
          ))
        )}
      </Page>
      <RatingSheet
        key={rating ? Object.values(rating.deal)[0] : "closed"}
        target={rating}
        onClose={() => setRating(null)}
        onDone={() => {
          setRating(null);
          load();
        }}
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  actions: { flexDirection: "row", gap: space.sm },
});

export default OrdersScreen;
