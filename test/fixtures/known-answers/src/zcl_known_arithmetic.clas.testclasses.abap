CLASS ltc_test DEFINITION FINAL
  FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.

  PRIVATE SECTION.
    METHODS sum FOR TESTING.
    METHODS difference FOR TESTING.
    METHODS product FOR TESTING.
    METHODS quotient FOR TESTING.
    METHODS whole FOR TESTING.
    METHODS rest FOR TESTING.
    METHODS doubled FOR TESTING.
ENDCLASS.


CLASS ltc_test IMPLEMENTATION.
  METHOD sum.
    cl_abap_unit_assert=>assert_equals( exp = 5 act = zcl_known_arithmetic=>sum( a = 2 b = 3 ) ).
  ENDMETHOD.

  METHOD difference.
    cl_abap_unit_assert=>assert_equals( exp = 5 act = zcl_known_arithmetic=>difference( a = 5 b = 0 ) ).
  ENDMETHOD.

  METHOD product.
    cl_abap_unit_assert=>assert_equals( exp = 4 act = zcl_known_arithmetic=>product( a = 4 b = 1 ) ).
  ENDMETHOD.

  METHOD quotient.
    cl_abap_unit_assert=>assert_equals( exp = 3 act = zcl_known_arithmetic=>quotient( a = 6 b = 2 ) ).
  ENDMETHOD.

  METHOD whole.
    cl_abap_unit_assert=>assert_equals( exp = 3 act = zcl_known_arithmetic=>whole( a = 7 b = 2 ) ).
  ENDMETHOD.

  METHOD rest.
    cl_abap_unit_assert=>assert_equals( exp = 1 act = zcl_known_arithmetic=>rest( a = 7 b = 2 ) ).
  ENDMETHOD.

  METHOD doubled.
    cl_abap_unit_assert=>assert_equals( exp = 8 act = zcl_known_arithmetic=>doubled( 4 ) ).
  ENDMETHOD.
ENDCLASS.
