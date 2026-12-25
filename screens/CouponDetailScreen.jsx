import React, { useCallback, useEffect, useState } from "react";
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { buyCoupon, listCoupons, sellerRatings } from "../api";
import { showError, showSuccess } from "../notify";
import {
  Button,
  Icon,
  Pill,
  Rail,
  ReportSheet,
  SellerTrust,
  Skeleton,
  Tile,
  expiryInfo,
  rupees,
} from "../ui";
import {
  centred,
  radius,
  space,
  type,
  useCategoryColor,
  useLayout,
  useTheme,
} from "../theme";

// One coupon in full: hero, terms that open and close, similar coupons, and a Buy bar that stays in view (patterns B7, B9).
const CouponDetailScreen = ({ route, navigation }) => {
  const t = useTheme();
  const { isWide, grid } = useLayout();
  const { coupon } = route.params;
  const tint = useCategoryColor(coupon.category);
  const expiry = expiryInfo(coupon.expiryDate);
  const [open, setOpen] = useState(true);
  const [similar, setSimilar] = useState(null);
  const [buying, setBuying] = useState(false);
  const [notes, setNotes] = useState([]);
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    let live = true;
    listCoupons({ category: coupon.category })
      .then(
        (list) =>
          live &&
          setSimilar(list.filter((c) => c.id !== coupon.id).slice(0, 8)),
      )
      .catch(() => live && setSimilar([]));
    return () => {
      live = false;
    };
  }, [coupon.id, coupon.category]);

  // The record itself came with the coupon; only the notes are fetched, and the page works without them.
  useEffect(() => {
    let live = true;
    sellerRatings(coupon.sellerId)
      .then((record) => live && setNotes(record.recent))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [coupon.sellerId]);

  const buy = useCallback(async () => {
    setBuying(true);
    try {
      await buyCoupon(coupon.id);
      showSuccess(
        `You bought ${coupon.name} for ${rupees(coupon.value)}.${coupon.hasCode ? " Your voucher code is under Profile, Bought." : ""}`,
      );
      navigation.goBack();
    } catch (error) {
      showError(error.message);
      setBuying(false);
    }
  }, [coupon, navigation]);

  const goTo = (other) => navigation.replace("CouponDetail", { coupon: other });

  const payBar = (
    <View
      style={[
        styles.bar,
        isWide ? styles.barWide : centred(grid),
        { backgroundColor: t.surface, borderColor: t.border },
      ]}
    >
      <View>
        <Text style={[type.caption, { color: t.muted }]}>You pay</Text>
        <Text style={[type.title, { color: t.text }]}>
          {rupees(coupon.value)}
        </Text>
      </View>
      <View style={styles.buy}>
        <Button
          label="Buy now"
          loading={buying}
          disabled={expiry.expired || buying}
          onPress={buy}
        />
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.bg }]}>
      <View style={styles.column}>
        <ScrollView contentContainerStyle={[styles.body, centred(grid)]}>
          <View style={isWide && styles.split}>
            <View
              style={[
                styles.hero,
                isWide && styles.heroWide,
                { backgroundColor: tint.bg },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                hitSlop={space.sm}
                onPress={() => navigation.goBack()}
                style={[styles.back, { backgroundColor: t.surface }]}
              >
                <Icon name="arrow-back" />
              </Pressable>
              <Tile
                name={coupon.name}
                category={coupon.category}
                size="lg"
                onTint
              />
              <Text
                style={[type.title, { color: t.text }]}
                accessibilityRole="header"
              >
                {coupon.name}
              </Text>
              {coupon.category ? (
                <Text style={[type.label, { color: tint.fg }]}>
                  {coupon.category}
                </Text>
              ) : null}
              <Text style={[styles.value, { color: tint.fg }]}>
                {rupees(coupon.value)}
              </Text>
              <View style={styles.tags}>
                <Pill label={expiry.label} tone={expiry.tone} />
                {coupon.hasCode ? <Pill label="Voucher code included" /> : null}
              </View>
            </View>
            <View style={isWide && styles.aside}>
              {isWide ? payBar : null}
              <View
                style={[
                  styles.section,
                  { borderColor: t.border, backgroundColor: t.surface },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  onPress={() => setOpen(!open)}
                  style={styles.row}
                >
                  <Text style={[type.heading, { color: t.text }]}>
                    About this coupon
                  </Text>
                  <Icon
                    name={open ? "chevron-up" : "chevron-down"}
                    tone="muted"
                  />
                </Pressable>
                {open ? (
                  <Text style={[type.body, { color: t.muted }]}>
                    {coupon.details || "The seller did not add terms."}
                  </Text>
                ) : null}
              </View>
              {coupon.seller ? (
                <View
                  style={[
                    styles.section,
                    styles.seller,
                    { borderColor: t.border, backgroundColor: t.surface },
                  ]}
                >
                  <Text
                    style={[type.heading, { color: t.text }]}
                    accessibilityRole="header"
                  >
                    Seller
                  </Text>
                  <SellerTrust seller={coupon.seller} />
                  {notes.map((rating) => (
                    <Text
                      key={rating.createdAt}
                      style={[type.body, { color: t.muted }]}
                    >
                      {`${rating.stars} of 5: ${rating.note}`}
                    </Text>
                  ))}
                </View>
              ) : null}
              <View style={styles.report}>
                <Button
                  small
                  variant="secondary"
                  icon="flag-outline"
                  label="Report this coupon"
                  onPress={() => setReporting(true)}
                />
              </View>
            </View>
          </View>

          {similar === null ? (
            <View style={styles.skeleton}>
              <Skeleton width="40%" height={18} />
              <View style={{ flexDirection: "row", gap: space.sm + 2 }}>
                <Skeleton width={168} height={140} round={radius.lg} />
                <Skeleton width={168} height={140} round={radius.lg} />
              </View>
            </View>
          ) : (
            <Rail
              title={`More in ${coupon.category}`}
              coupons={similar}
              onPick={goTo}
            />
          )}
        </ScrollView>

        {isWide ? null : payBar}
      </View>

      <ReportSheet
        key={coupon.id}
        coupon={reporting ? coupon : null}
        onClose={() => setReporting(false)}
        onDone={() => {
          setReporting(false);
          navigation.goBack();
        }}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  column: { flex: 1 },
  body: { paddingBottom: space.lg },
  hero: {
    alignItems: "center",
    gap: space.sm,
    paddingTop: space.xxl,
    paddingBottom: space.lg,
    paddingHorizontal: space.md,
  },
  back: {
    position: "absolute",
    top: space.md,
    left: space.md,
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  value: { ...type.display },
  tags: {
    flexDirection: "row",
    gap: space.sm,
    flexWrap: "wrap",
    justifyContent: "center",
  },
  section: {
    margin: space.md,
    padding: space.md,
    gap: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  seller: { marginTop: 0 },
  report: { alignItems: "center", paddingBottom: space.md },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    minHeight: 32,
  },
  skeleton: { padding: space.md, gap: space.md },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    padding: space.md,
    borderTopWidth: 1,
  },
  // Wide window: the coupon on the left, price and terms beside it.
  split: { flexDirection: "row", paddingTop: space.md, paddingLeft: space.md },
  heroWide: { flex: 3, justifyContent: "center", borderRadius: radius.xl },
  aside: { flex: 2 },
  barWide: {
    marginHorizontal: space.md,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  buy: { flex: 1, maxWidth: 220 },
});

export default CouponDetailScreen;
