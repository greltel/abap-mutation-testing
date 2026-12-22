CLASS ltc_test DEFINITION FINAL
  FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.

  PRIVATE SECTION.
    METHODS gross FOR TESTING.
ENDCLASS.


CLASS ltc_test IMPLEMENTATION.
  METHOD gross.
    cl_abap_unit_assert=>assert_equals( exp = 120 act = zcl_known_local=>gross( 100 ) ).
  ENDMETHOD.
ENDCLASS.
