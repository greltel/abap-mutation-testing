CLASS ltc_discount DEFINITION FINAL
  FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.

  PRIVATE SECTION.
    METHODS given_50_then_no_discount  FOR TESTING.
    METHODS given_100_then_10_percent  FOR TESTING.
    METHODS given_150_then_10_percent  FOR TESTING.
    METHODS given_1000_then_20_percent FOR TESTING.
ENDCLASS.


CLASS ltc_discount IMPLEMENTATION.
  METHOD given_50_then_no_discount.
    cl_abap_unit_assert=>assert_equals( exp = 0
                                        act = NEW zcl_discount( )->percent( 50 ) ).
  ENDMETHOD.

  METHOD given_100_then_10_percent.
    cl_abap_unit_assert=>assert_equals( exp = 10
                                        act = NEW zcl_discount( )->percent( 100 )
                                        msg = `The lower limit itself earns the discount` ).
  ENDMETHOD.

  METHOD given_150_then_10_percent.
    cl_abap_unit_assert=>assert_equals( exp = 10
                                        act = NEW zcl_discount( )->percent( 150 ) ).
  ENDMETHOD.

  METHOD given_1000_then_20_percent.
    cl_abap_unit_assert=>assert_equals( exp = 20
                                        act = NEW zcl_discount( )->percent( 1000 ) ).
  ENDMETHOD.
ENDCLASS.
